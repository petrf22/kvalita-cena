package cz.kvalitacena.notice

import cz.kvalitacena.network.Category
import cz.kvalitacena.network.OwnNoticeMatch
import cz.kvalitacena.network.ProductNotice
import cz.kvalitacena.network.ProductSummary
import java.time.Instant
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class OwnNoticeLogicTest {

  private val category = Category(id = "1", name = "Potraviny", slug = "potraviny", path = "potraviny")

  private fun notice(
    id: String,
    kind: String = "AUTHORITY_FINDING",
    sentiment: String = "NEGATIVE",
    severity: String = "INFO",
    publishedAt: String? = "2026-12-10T08:00:00Z",
  ) = ProductNotice(
    id = id,
    kind = kind,
    sentiment = sentiment,
    severity = severity,
    title = "Titulek $id",
    body = "Text",
    publishedAt = publishedAt,
  )

  private fun product(id: String) = ProductSummary(id = id, name = "Zboží $id", category = category)

  private fun match(notice: ProductNotice, productId: String?, matchedAt: String? = null) =
    OwnNoticeMatch(notice, productId?.let { product(it) }, matchedAt)

  @Test
  fun groupsMatchesOfOneNoticeIntoOneCardWithAllProducts() {
    val finding = notice("1")
    val groups = groupOwnMatches(listOf(match(finding, "10"), match(finding, "11"), match(finding, "10")))
    assertEquals(1, groups.size)
    assertEquals(listOf("10", "11"), groups.single().products.map { it.id })
  }

  @Test
  fun keepsNoticeWhoseProductTheUserNoLongerSees() {
    val groups = groupOwnMatches(listOf(match(notice("1"), null)))
    assertEquals(1, groups.size)
    assertTrue(groups.single().products.isEmpty())
  }

  @Test
  fun recallGoesFirstOtherwiseServerOrderIsKept() {
    val award = notice("1", kind = "AWARD", sentiment = "POSITIVE")
    val finding = notice("2")
    val recall = notice("3", kind = "RECALL", severity = "HIGH")
    val finding2 = notice("4")
    val groups = groupOwnMatches(listOf(award, finding, recall, finding2).map { match(it, "10") })
    assertEquals(listOf("3", "2", "4", "1"), groups.map { it.notice.id })
  }

  @Test
  fun newIdsAreOnlyThosePublishedAfterLastSeen() {
    val groups = groupOwnMatches(listOf(
      notice("old", publishedAt = "2026-12-01T10:00:00+01:00"),
      notice("new", publishedAt = "2026-12-15T10:00:00+01:00"),
      notice("broken", publishedAt = "včera"),
      notice("missing", publishedAt = null),
    ).map { match(it, "10") })
    assertEquals(setOf("new"), newOwnNoticeIds(groups, Instant.parse("2026-12-10T00:00:00Z")))
  }

  /** Vazba potvrzená až po zveřejnění (a po poslední návštěvě) je nová, i když zveřejnění ne. */
  @Test
  fun linkConfirmedLaterMakesOldNoticeNew() {
    val old = notice("1", publishedAt = "2026-12-01T10:00:00Z")
    val groups = groupOwnMatches(listOf(
      match(old, "10", matchedAt = "2026-12-01T10:00:00Z"),
      match(old, "11", matchedAt = "2026-12-14T09:00:00+01:00"),
    ))
    assertEquals(Instant.parse("2026-12-14T08:00:00Z"), groups.single().matchedAt)
    assertEquals(setOf("1"), newOwnNoticeIds(groups, Instant.parse("2026-12-10T00:00:00Z")))
  }

  @Test
  fun firstViewMarksNothingAsNew() {
    assertTrue(newOwnNoticeIds(groupOwnMatches(listOf(match(notice("1"), "10"))), null).isEmpty())
  }

  @Test
  fun firstCheckLooksBackAWeek() {
    val now = Instant.parse("2026-12-16T19:00:00Z")
    assertEquals(Instant.parse("2026-12-09T19:00:00Z"), checkSince(null, null, now))
  }

  @Test
  fun laterCheckStartsAtLaterOfLastCheckAndLastSeenMinusOverlap() {
    val now = Instant.parse("2026-12-16T19:00:00Z")
    val lastCheck = Instant.parse("2026-12-15T19:00:00Z")
    val lastSeen = Instant.parse("2026-12-16T08:00:00Z")
    assertEquals(Instant.parse("2026-12-16T07:00:00Z"), checkSince(lastCheck, lastSeen, now))
    assertEquals(Instant.parse("2026-12-15T18:00:00Z"), checkSince(lastCheck, null, now))
  }

  @Test
  fun notifiesEachUnknownNoticeOnceEvenForSeveralProducts() {
    val a = notice("a")
    val b = notice("b")
    val fresh = noticesToNotify(listOf(match(a, "1"), match(a, "2"), match(b, "1")), knownIds = listOf("b"))
    assertEquals(listOf("a"), fresh.map { it.id })
  }

  @Test
  fun rememberedIdsKeepNewestAndStayBounded() {
    assertEquals(listOf("b", "c", "a"), rememberNoticeIds(listOf("a", "b", "c"), listOf("a")))
    assertEquals(listOf("c", "d"), rememberNoticeIds(listOf("a", "b", "c"), listOf("d"), max = 2))
  }

  @Test
  fun notificationContentSaysCountAlertAndSingleTitle() {
    assertNull(noticeNotificationContent(emptyList()))

    val single = noticeNotificationContent(listOf(notice("1")))!!
    assertEquals(1, single.count)
    assertFalse(single.alert)
    assertEquals("Titulek 1", single.singleTitle)

    val many = noticeNotificationContent(listOf(notice("1"), notice("2", kind = "RECALL", severity = "HIGH")))!!
    assertEquals(2, many.count)
    assertTrue(many.alert)
    assertNull(many.singleTitle)
  }
}
