package cz.kvalitacena.db.repo;

import cz.kvalitacena.db.entity.AppUser;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.UUID;

public interface AppUserRepository extends JpaRepository<AppUser, Long> {

  Optional<AppUser> findByEmailHash(byte[] emailHash);

  Optional<AppUser> findByPublicUid(UUID publicUid);

  boolean existsByPublicHandle(String publicHandle);

  // Jazyk a země jen cíleným UPDATE: uložení celé entity by vrátilo zemi, kterou mezitím zapsalo
  // jiné zařízení (docs/lokalizace.md, „Country selector v UI").

  @Modifying(flushAutomatically = true, clearAutomatically = true)
  @Query("UPDATE AppUser u SET u.locale = :locale WHERE u.publicUid = :publicUid")
  int updateLocale(@Param("publicUid") UUID publicUid, @Param("locale") String locale);

  @Modifying(flushAutomatically = true, clearAutomatically = true)
  @Query("UPDATE AppUser u SET u.country = :country WHERE u.publicUid = :publicUid")
  int updateCountry(@Param("publicUid") UUID publicUid, @Param("country") String country);

  /** Doplnění výchozí země — skutečnou volbu nikdy nepřepíše. */
  @Modifying(flushAutomatically = true, clearAutomatically = true)
  @Query("UPDATE AppUser u SET u.country = :country WHERE u.publicUid = :publicUid AND u.country IS NULL")
  int initializeCountry(@Param("publicUid") UUID publicUid, @Param("country") String country);
}
