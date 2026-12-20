package cz.kvalitacena.config;

import cz.kvalitacena.security.ApiTokenAuthenticationFilter;
import cz.kvalitacena.security.ClientVersionFilter;
import cz.kvalitacena.security.JwtAuthenticationFilter;
import jakarta.servlet.DispatcherType;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.argon2.Argon2PasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
@RequiredArgsConstructor
public class SecurityConfig {

  private final JwtAuthenticationFilter jwtAuthenticationFilter;
  private final ApiTokenAuthenticationFilter apiTokenAuthenticationFilter;
  private final ClientVersionFilter clientVersionFilter;
  private final SecurityProperties securityProperties;

  /** Argon2id pro hash OTP kódů — potřebuje Bouncy Castle na classpath, viz build.gradle. */
  @Bean
  public PasswordEncoder codeEncoder() {
    return Argon2PasswordEncoder.defaultsForSpringSecurity_v5_8();
  }

  @Bean
  public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
    http
        .csrf(AbstractHttpConfigurer::disable) // stateless Bearer auth, žádné session cookies
        .cors(cors -> cors.configurationSource(corsConfigurationSource()))
        .sessionManagement(sess -> sess.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .authorizeHttpRequests(authz -> authz
            // ERROR dispatch na /error jen vykresluje stav, o kterém už rozhodl původní request
            // (včetně 401/403 z autorizace níž). Auth filtry jsou OncePerRequestFilter a ERROR
            // dispatch přeskakují, takže by tu request byl anonymní a anyRequest().authenticated()
            // by každou 404/400/500 přepsal na 403 bez těla. Záměrně dispatcher type, ne
            // requestMatchers("/error") — přímý request na /error zůstává za autentizací.
            .dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
            .requestMatchers("/api/auth/**").permitAll()
            // Autorizaci (kdo smí nahrát/smazat, co je vidět skryté) řeší MediaService z
            // Authentication, kterou JwtAuthenticationFilter naplní i tady stejně jako u
            // GraphQL — stejný princip "autorizace jako predikát", ne blokování na URL.
            .requestMatchers("/api/media/**").permitAll()
            // AccountController (GDPR export/výmaz) si autorizaci hlídá sám nad Authentication
            // stejně jako EmailChangeController — permitAll tu neznamená "bez přihlášení",
            // jen že se to nekontroluje blokováním URL (viz komentáře výš).
            .requestMatchers("/api/me/**").permitAll()
            // Účtenky člověka: vlastnictví hlídá ReceiptController/ReceiptService stejně jako
            // u /api/media — obrázek smí vidět vlastník NEBO worker (docs/soukromi.md, „Účtenky").
            .requestMatchers("/api/receipts/**").permitAll()
            // Worker účtenek (docs/ai.md) — jediné místo, kde se blokuje už na URL: strojový
            // token jinam nepatří a sem nepatří nikdo jiný.
            .requestMatchers("/api/worker/receipts/**").hasRole("RECEIPT_WORKER")
            // Kurátor označení z účtenek (tools/uctenky/curate.py) — stejně jen strojový token,
            // jiný rozsah než worker (ApiTokenScope.LABEL_CURATOR).
            .requestMatchers("/api/curator/**").hasRole("LABEL_CURATOR")
            // Agent upozornění ke zboží (tools/upozorneni/, docs/upozorneni.md,
            // ApiTokenScope.NOTICE_AGENT). Nález z úředního zdroje zveřejní sám — jen když URL
            // nálezu leží na doméně toho úřadu (NoticeProperties.isOfficial); vše ostatní je
            // návrh do fronty moderátora.
            .requestMatchers("/api/agent/notices/**").hasRole("NOTICE_AGENT")
            // Agent akčních letáků (tools/letaky/, docs/letaky.md, ApiTokenScope.LEAFLET_AGENT) —
            // jen návrhy; zveřejňuje moderátor.
            .requestMatchers("/api/agent/leaflets/**").hasRole("LEAFLET_AGENT")
            // Ruční nahrání letáku a stránky pro moderátora — roli hlídá LeafletController sám
            // nad Authentication (stejně jako /api/receipts/**).
            .requestMatchers("/api/leaflets/**").permitAll()
            .requestMatchers("/actuator/health/**", "/actuator/info/**").permitAll()
            // GraphQL běží na jednom endpointu pro anonymní (T0) i přihlášené uživatele —
            // odstupňování přístupu (docs/reputace.md) řeší predikáty v resolverech/ViewerContext,
            // ne blokování na úrovni URL (viz docs/datovy-model.md, "Autorizace jako predikát").
            .requestMatchers("/graphql", "/graphiql/**").permitAll()
            .anyRequest().authenticated())
        .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class)
        .addFilterBefore(apiTokenAuthenticationFilter, JwtAuthenticationFilter.class)
        .addFilterAfter(clientVersionFilter, JwtAuthenticationFilter.class);

    return http.build();
  }

  private UrlBasedCorsConfigurationSource corsConfigurationSource() {
    CorsConfiguration config = new CorsConfiguration();
    config.setAllowCredentials(true);
    config.setAllowedOrigins(securityProperties.getAllowedOrigins());
    config.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "OPTIONS"));
    config.setAllowedHeaders(List.of("*"));

    UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
    source.registerCorsConfiguration("/**", config);
    return source;
  }
}
