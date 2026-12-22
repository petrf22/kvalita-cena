package cz.kvalitacena.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import cz.kvalitacena.controller.RetailChainAdminGraphQlController;
import cz.kvalitacena.controller.RetailChainInput;
import cz.kvalitacena.db.entity.ChainFormat;
import cz.kvalitacena.db.entity.ChainStatus;
import cz.kvalitacena.db.entity.ChainType;
import cz.kvalitacena.db.entity.RetailChain;
import cz.kvalitacena.db.repo.RetailChainRepository;
import cz.kvalitacena.exception.ErrorCode;
import cz.kvalitacena.service.RetailChainImportService.ImportResult;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.annotation.Transactional;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Import a správa řetězců nad skutečným souborem a Postgresem (docs/retezce.md). */
@Testcontainers
@SpringBootTest
@Transactional
class RetailChainImportIntegrationTest {

  @Container
  static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:17");

  @DynamicPropertySource
  static void registerProperties(DynamicPropertyRegistry registry) {
    registry.add("spring.datasource.url", postgres::getJdbcUrl);
    registry.add("spring.datasource.username", postgres::getUsername);
    registry.add("spring.datasource.password", postgres::getPassword);
    registry.add("spring.docker.compose.enabled", () -> false);
  }

  @Autowired private RetailChainImportService importService;
  @Autowired private RetailChainAdminService adminService;
  @Autowired private RetailChainAdminGraphQlController adminController;
  @Autowired private RetailChainRepository repository;
  @Autowired private JdbcTemplate jdbc;

  private final ObjectMapper json = new ObjectMapper();

  @Test
  void startupImportsWholeFileAndKeepsSeed() throws IOException {
    int count = file().get("count").asInt();
    assertThat(count("external_id IS NOT NULL")).isEqualTo(count);
    // Seed 2026-08-29 má 31 řetězců, 21 z nich je i v souboru.
    assertThat(count("TRUE")).isEqualTo(count + 10);
    assertThat(count("slug IN ('enapo', 'coop-tip', 'coop-jednota') AND external_id IS NULL")).isEqualTo(3);
  }

  @Test
  void secondRunChangesNothing() throws IOException {
    ObjectNode file = file();
    assertThat(run(file)).isEqualTo(new ImportResult(file.get("version").asText(), 0, 0, file.get("count").asInt()));
  }

  @Test
  void seedRowsWithDifferentSlugKeepSlugAndName() {
    RetailChain penny = byExternalId("cz-penny");
    assertThat(penny.getSlug()).isEqualTo("penny-market");
    assertThat(penny.getName()).isEqualTo("Penny Market");
    assertThat(penny.getBrandKey()).isEqualTo("penny");
    assertThat(byExternalId("cz-kosik").getChainType()).isEqualTo(ChainType.ONLINE);
  }

  @Test
  void manualChangesSurviveNextImportAndOtherFieldsUpdate() throws IOException {
    RetailChain billa = byExternalId("cz-billa");
    adminService.update(billa.getId(), billa.getVersion(), input(billa, "Billa ručně"));
    adminService.setHidden(billa.getId(), true);
    ObjectNode file = file();
    row(file, "cz-billa").put("name", "Billa ze souboru").put("owner", "Nový vlastník");

    assertThat(run(file).updated()).isEqualTo(1);

    RetailChain after = byExternalId("cz-billa");
    assertThat(after.getName()).isEqualTo("Billa ručně");
    assertThat(after.getOwner()).isEqualTo("Nový vlastník");
    assertThat(after.isHidden()).isTrue();
    assertThat(after.getLockedFields()).containsExactly("name");
    assertThat(repository.searchByText("billa", "CZ", 20)).isEmpty();
  }

  @Test
  void rowMissingInFileIsKept() throws IOException {
    ObjectNode file = file();
    ArrayNode chains = (ArrayNode) file.get("chains");
    String removed = chains.remove(0).get("id").asText();
    file.put("count", chains.size());

    run(file);

    assertThat(byExternalId(removed)).isNotNull();
  }

  @Test
  void invalidFileIsRejectedBeforeAnyWrite() throws IOException {
    ObjectNode wrongCount = file();
    row(wrongCount, "cz-billa").put("name", "Jiná");
    wrongCount.put("count", 1);
    assertThatThrownBy(() -> run(wrongCount)).isInstanceOf(IllegalArgumentException.class);
    ObjectNode wrongId = file();
    row(wrongId, "cz-billa").put("id", "cz-lidl");
    assertThatThrownBy(() -> run(wrongId)).isInstanceOf(IllegalArgumentException.class);
    ObjectNode nullAlias = file();
    row(nullAlias, "cz-billa").put("name", "Jiná").putArray("aliases").addNull();
    assertThatThrownBy(() -> run(nullAlias)).isInstanceOf(IllegalArgumentException.class);
    ObjectNode blankAlias = file();
    row(blankAlias, "cz-billa").put("name", "Jiná").putArray("aliases").add(" ");
    assertThatThrownBy(() -> run(blankAlias)).isInstanceOf(IllegalArgumentException.class);
    ObjectNode badDate = file();
    row(badDate, "cz-billa").put("name", "Jiná").put("store_count", 1).put("store_count_as_of", "2026-13");
    assertThatThrownBy(() -> run(badDate)).isInstanceOf(IllegalArgumentException.class);
    ObjectNode badUrl = file();
    row(badUrl, "cz-billa").put("name", "Jiná").put("source_url", "javascript:alert(1)");
    assertThatThrownBy(() -> run(badUrl)).isInstanceOf(IllegalArgumentException.class);
    ObjectNode manyAliases = file();
    ArrayNode aliases = row(manyAliases, "cz-billa").put("name", "Jiná").putArray("aliases");
    for (int i = 0; i < 31; i++) aliases.add("Název " + i);
    assertThatThrownBy(() -> run(manyAliases)).isInstanceOf(IllegalArgumentException.class);
    assertThat(byExternalId("cz-billa").getName()).isEqualTo("Billa");
  }

  @Test
  void everyImportedChainCanBeSavedInAdminWithoutLockingAnything() {
    for (RetailChain chain : repository.findAll()) {
      List<String> locked = chain.getLockedFields();
      RetailChain saved = adminService.update(chain.getId(), chain.getVersion(), input(chain, chain.getName()));
      assertThat(saved.getLockedFields()).as(chain.getName()).isEqualTo(locked);
    }
  }

  @Test
  void searchUsesAliasesCountryAndStatus() {
    assertThat(names("penny", "CZ")).containsExactly("Penny Market");
    assertThat(names("ZABKA", "CZ")).containsExactly("Žabka");
    assertThat(names("zabka", "PL")).containsExactly("Żabka");
    assertThat(byExternalId("cz-zabka").getBrandKey()).isNotEqualTo(byExternalId("pl-zabka").getBrandKey());
    // Nejednoznačný alias nabídne obě sítě, vybírá uživatel.
    assertThat(names("aldi", "DE")).hasSize(2);
    assertThat(names("netto", "DE")).hasSize(2);
    // cz-zbozi-z-palet je planned, de-real a de-tegut defunct.
    assertThat(names("zbozi z palet", "CZ")).isEmpty();
    assertThat(names("tegut", "DE")).isEmpty();
    assertThat(names("mere", "CZ")).contains("Mere");
    assertThat(names("billa", "SK")).containsExactly("Billa");
  }

  @Test
  void adminCreatesChainAndDuplicateNameIsRejected() throws IOException {
    RetailChain created = adminService.create("CZ", input("Můj obchod", ChainFormat.ONLINE));
    assertThat(created.getSlug()).isEqualTo("muj-obchod");
    assertThat(created.getChainType()).isEqualTo(ChainType.ONLINE);
    assertThat(names("muj obchod", "CZ")).containsExactly("Můj obchod");
    assertThatThrownBy(() -> adminService.create("CZ", input("MUJ OBCHOD", null)))
        .extracting("code").isEqualTo(ErrorCode.CHAIN_DUPLICATE);
    assertThat(adminService.create("SK", input("Můj obchod", null)).getCountry()).isEqualTo("SK");
    assertThatThrownBy(() -> adminService.create("XX", input("Jiný", null)))
        .extracting("code").isEqualTo(ErrorCode.UNSUPPORTED_COUNTRY);
    assertThatThrownBy(() -> adminService.create("CZ", input("  ", null)))
        .extracting("code").isEqualTo(ErrorCode.CHAIN_INVALID);
    assertThat(run(file()).unchanged()).isEqualTo(file().get("count").asInt());
  }

  @Test
  void staleFormIsRejectedAndKeepsFirstAdminsChange() {
    RetailChain billa = byExternalId("cz-billa");
    int loaded = billa.getVersion();
    RetailChainInput stale = input(billa, "Billa druhá");
    RetailChain saved = adminService.update(billa.getId(), loaded, input(billa, "Billa první"));
    assertThat(saved.getVersion()).isGreaterThan(loaded);

    assertThatThrownBy(() -> adminService.update(billa.getId(), loaded, stale))
        .extracting("code").isEqualTo(ErrorCode.CHAIN_CHANGED);
    assertThat(byExternalId("cz-billa").getName()).isEqualTo("Billa první");
    assertThat(adminService.update(billa.getId(), saved.getVersion(), stale).getName()).isEqualTo("Billa druhá");
  }

  @Test
  void adminListFiltersAndCounts() {
    assertThat(adminService.list("tegut", null, null, null, 20, 0).total()).isEqualTo(1);
    assertThat(adminService.list(null, "DE", ChainStatus.DEFUNCT, false, 20, 0).total()).isEqualTo(2);
    var page = adminService.list(null, null, null, null, 10, 10);
    assertThat(page.items()).hasSize(10);
    assertThat(page.total()).isEqualTo(count("TRUE"));
  }

  @Test
  void anonymousCannotManageChains() {
    assertThatThrownBy(() -> adminController.adminChains(null, null, null, null, 20, 0, null))
        .extracting("code").isEqualTo(ErrorCode.CHAIN_REQUIRES_ADMIN);
    assertThatThrownBy(() -> adminController.createChain("CZ", input("X", null), null))
        .extracting("code").isEqualTo(ErrorCode.CHAIN_REQUIRES_ADMIN);
    assertThatThrownBy(() -> adminController.updateChain(1L, 0, input("X", null), null))
        .extracting("code").isEqualTo(ErrorCode.CHAIN_REQUIRES_ADMIN);
    assertThatThrownBy(() -> adminController.setChainHidden(1L, true, null))
        .extracting("code").isEqualTo(ErrorCode.CHAIN_REQUIRES_ADMIN);
  }

  private ObjectNode file() throws IOException {
    try (var in = new ClassPathResource(RetailChainImportRunner.FILE).getInputStream()) {
      return (ObjectNode) json.readTree(in);
    }
  }

  private static ObjectNode row(ObjectNode file, String id) {
    for (var row : file.get("chains")) if (id.equals(row.get("id").asText())) return (ObjectNode) row;
    throw new AssertionError(id);
  }

  private ImportResult run(ObjectNode file) throws IOException {
    return importService.importFrom(new ByteArrayInputStream(json.writeValueAsBytes(file)));
  }

  private RetailChain byExternalId(String id) {
    return repository.findAll().stream().filter(c -> id.equals(c.getExternalId())).findFirst().orElseThrow();
  }

  private List<String> names(String query, String country) {
    return repository.searchByText(query, country, 20).stream().map(RetailChain::getName).toList();
  }

  private int count(String where) {
    repository.flush();
    return jdbc.queryForObject("SELECT count(*) FROM core.retail_chain WHERE " + where, Integer.class);
  }

  private static RetailChainInput input(String name, ChainFormat format) {
    return new RetailChainInput(name, null, format, null, ChainStatus.ACTIVE, null, null, null, List.of(), null,
        false, null);
  }

  private static RetailChainInput input(RetailChain c, String name) {
    return new RetailChainInput(name, c.getCategory(), c.getFormat(), c.getOwner(), c.getStatus(), c.getStoreCount(),
        c.getStoreCountQualifier(), c.getStoreCountAsOf(), c.getAliases(), c.getNote(), c.isVerified(),
        c.getSourceUrl());
  }
}
