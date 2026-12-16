package cz.kvalitacena.db.entity;

import jakarta.persistence.*;
import lombok.*;
import org.springframework.data.domain.Persistable;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "product", schema = "core")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder(toBuilder = true)
public class Product implements Persistable<Long> {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(name = "name", length = 200)
  private String name;

  // Jazyk PRIMÁRNÍHO názvu výš (docs/lokalizace.md). Překlady do dalších jazyků leží
  // v core.product_name, nikdy tady. Výchozí 'cs' odpovídá tomu, že čeština je zdrojový
  // jazyk projektu; zakládací služby ho stejně vždy vyplní podle jazyka klienta.
  //
  // POZOR: ProductOverlayService na DETACHED kopii přepisuje name i nameLang na EFEKTIVNÍ
  // hodnotu pro jazyk requestu (a ta může být z jiného jazyka, když v tom klientově název
  // chybí). Kdo potřebuje uložený primární jazyk, musí sáhnout na entitu PŘED překryvem —
  // tak to dělá CatalogEditService, které si drží storedProduct zvlášť.
  @Column(name = "name_lang", nullable = false, length = 5)
  @Builder.Default
  private String nameLang = "cs";

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "brand_id", foreignKey = @ForeignKey(name = "fk_product_brand"))
  private Brand brand;

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "category_id", foreignKey = @ForeignKey(name = "fk_product_category"))
  private Category category;

  @Enumerated(EnumType.STRING)
  @Column(name = "unit_base", length = 10)
  private UnitBase unitBase;

  @Column(name = "net_content_value", precision = 12, scale = 3)
  private BigDecimal netContentValue;

  @Enumerated(EnumType.STRING)
  @Column(name = "net_content_uom", length = 5)
  private NetContentUom netContentUom;

  // Vždy v základní jednotce (kg / l / ks) — z ní se počítá jednotková cena (docs/datovy-model.md).
  @Column(name = "net_content_base", precision = 12, scale = 6)
  private BigDecimal netContentBase;

  @Column(name = "pieces_in_pack")
  private Integer piecesInPack;

  @Column(name = "is_variable_weight", nullable = false)
  @Builder.Default
  private boolean variableWeight = false;

  // Druhová položka bez čárového kódu ("Chléb konzumní", "Brambory konzumní") — sdílený
  // koš pro bezkódové zápisy, ne totéž co "produktu zatím chybí kód". Confidence agregátu
  // je pro ni zastropovaná na MEDIUM, viz PriceAggregationService (docs/reputace.md).
  @Column(name = "is_generic", nullable = false)
  @Builder.Default
  private boolean generic = false;

  @Enumerated(EnumType.STRING)
  @Column(name = "catalog_scope", nullable = false, length = 20)
  @Builder.Default
  private ProductScope catalogScope = ProductScope.GLOBAL;

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "scope_chain_id", foreignKey = @ForeignKey(name = "fk_product_scope_chain"))
  private RetailChain scopeChain;

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "scope_store_id", foreignKey = @ForeignKey(name = "fk_product_scope_store"))
  private Store scopeStore;

  @Enumerated(EnumType.STRING)
  @Column(name = "status", nullable = false, length = 20)
  @Builder.Default
  private ProductStatus status = ProductStatus.ACTIVE;

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "merged_into_id", foreignKey = @ForeignKey(name = "fk_product_merged_into"))
  private Product mergedInto;

  @Enumerated(EnumType.STRING)
  @Column(name = "data_origin", nullable = false, length = 20)
  @Builder.Default
  private DataOrigin dataOrigin = DataOrigin.OWN;

  @Column(name = "created_by_user_id")
  private Long createdByUserId;

  // Zboží z účtenky (RECEIPT) je druhová položka bez ověřených náležitostí — klient ho
  // kreslí jinak, hledání ho řadí za ostatní (docs/datovy-model.md, „Účtenky").
  @Enumerated(EnumType.STRING)
  @Column(name = "created_via", nullable = false, length = 10)
  @Builder.Default
  private ProductCreatedVia createdVia = ProductCreatedVia.USER;

  @Column(name = "created_at", nullable = false, columnDefinition = "TIMESTAMPTZ")
  private OffsetDateTime createdAt;

  @Column(name = "updated_at", nullable = false, columnDefinition = "TIMESTAMPTZ")
  private OffsetDateTime updatedAt;

  // Uživatelská vrstva nad globálními daty (docs/datovy-model.md) — job zatím neběží, takže
  // je v etapě 1 vždy NULL a klient vše zobrazuje jako "neověřeno".
  @Column(name = "verified_at", columnDefinition = "TIMESTAMPTZ")
  private OffsetDateTime verifiedAt;

  @Column(name = "processed_at", columnDefinition = "TIMESTAMPTZ")
  private OffsetDateTime processedAt;

  // Skryto po nahlášení (core.record_flag) — vidí jen autor, čeká na přezkum.
  @Column(name = "hidden_at", columnDefinition = "TIMESTAMPTZ")
  private OffsetDateTime hiddenAt;

  // Nastavuje ProductOverlayService PO načtení, na detached kopii (toBuilder()) — NIKDY na
  // spravované entitě uvnitř transakce, jinak by to Hibernate propsalo zpátky do DB
  // (CLAUDE.md, "autorizace je predikát v dotazu, ne filtr v resolveru").
  @Transient
  @Builder.Default
  private boolean editedByMe = false;

  // Efektivní OFF vrstva — pouze na detached kopii z ProductOverlayService, nikdy v core.*.
  @Transient
  private String externalBrandName;

  @Transient
  @Builder.Default
  private boolean offBacked = false;

  @Transient
  private String offImageFrontUrl;

  @Transient
  private String offImageFrontSmallUrl;

  /** Databáze rodiny Open Food Facts, ze které je overlay (atribuce) — null bez OFF snapshotu. */
  @Transient
  private String offSourceDb;

  // Jazyk obalu na vybrané OFF fotce (NULL u starých snapshotů bez selected_images) —
  // klient podle něj označí fotku, která je z jiného jazyka než appka.
  @Transient
  private String offImageLang;

  // Všechny fotky z OFF snapshotu (obal i etiketa, všechny jazyky), jazyk requestu první.
  @Transient
  @Builder.Default
  private List<OffProductImage> offImages = new ArrayList<>();

  @PrePersist
  protected void onCreate() {
    createdAt = OffsetDateTime.now();
    updatedAt = createdAt;
  }

  @PreUpdate
  protected void onUpdate() {
    updatedAt = OffsetDateTime.now();
  }

  @Override
  public boolean isNew() {
    return id == null;
  }

  /** Job zatím neběží (etapa 2/3) — dokud je verifiedAt NULL, klient zobrazí "neověřeno". */
  public boolean isVerified() {
    return verifiedAt != null;
  }
}
