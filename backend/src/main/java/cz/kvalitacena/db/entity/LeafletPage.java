package cz.kvalitacena.db.entity;

import jakarta.persistence.*;
import lombok.*;
import org.springframework.data.domain.Persistable;

/** Vyrenderovaná stránka letáku — {@code bbox} položek je relativní k TOMUHLE obrázku. */
@Entity
@Table(name = "leaflet_page", schema = "ai")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class LeafletPage implements Persistable<Long> {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(name = "leaflet_id", nullable = false)
  private Long leafletId;

  @Column(name = "page_no", nullable = false)
  private int pageNo;

  @Column(name = "storage_key", length = 200)
  private String storageKey;

  @Column(name = "width", nullable = false)
  private int width;

  @Column(name = "height", nullable = false)
  private int height;

  @Override
  public boolean isNew() {
    return id == null;
  }
}
