package cz.kvalitacena.ui.feedback

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class FeedbackValidationTest {

  // Výchozí limity serveru (app.feedback.* v backendovém application.yml).
  private val minSubject = 3
  private val maxSubject = 120
  private val maxBody = 2000
  private val maxComment = 300

  @Test
  fun subjectIsNormalizedLikeOnServer() {
    assertEquals("Sken nenajde zbozi", normalizeFeedbackSubject("  Sken \n nenajde\t\tzbozi "))
  }

  @Test
  fun subjectLengthIsCheckedAfterNormalization() {
    assertFalse(isFeedbackSubjectValid("", minSubject, maxSubject))
    assertFalse(isFeedbackSubjectValid(" ab   ", minSubject, maxSubject))
    // Tři znaky až po sloučení mezer: „a b" je platný, „a   " ne.
    assertTrue(isFeedbackSubjectValid("a    b", minSubject, maxSubject))
    assertTrue(isFeedbackSubjectValid("x".repeat(maxSubject), minSubject, maxSubject))
    assertFalse(isFeedbackSubjectValid("x".repeat(maxSubject + 1), minSubject, maxSubject))
  }

  @Test
  fun bodyMustNotBeBlankAndMustFitAfterTrim() {
    assertFalse(isFeedbackBodyValid("", maxBody))
    assertFalse(isFeedbackBodyValid("   \n ", maxBody))
    assertTrue(isFeedbackBodyValid("appka mi spadla", maxBody))
    assertTrue(isFeedbackBodyValid("  " + "x".repeat(maxBody) + "  ", maxBody))
    assertFalse(isFeedbackBodyValid("x".repeat(maxBody + 1), maxBody))
  }

  @Test
  fun ratingCommentIsOptionalButLimited() {
    assertTrue(isFeedbackRatingCommentValid("", maxComment))
    assertTrue(isFeedbackRatingCommentValid("x".repeat(maxComment), maxComment))
    assertFalse(isFeedbackRatingCommentValid("x".repeat(maxComment + 1), maxComment))
  }

  @Test
  fun crashReportIsAppendedUnderHeader() {
    val result = feedbackBodyWithCrashReport(" Spadlo to. ", "trace\n", "Zaznam:", maxBody)
    assertEquals("Spadlo to.\n\nZaznam:\ntrace", result)
  }

  @Test
  fun crashReportIsTruncatedToFitBodyLimit() {
    val body = "x".repeat(1900)
    val result = feedbackBodyWithCrashReport(body, "y".repeat(5000), "Zaznam:", maxBody)
    assertEquals(maxBody, result.length)
    assertTrue(result.startsWith(body))
    assertTrue(isFeedbackBodyValid(result, maxBody))
  }

  @Test
  fun userTextIsNeverShortenedForCrashReport() {
    val body = "x".repeat(maxBody - 3)
    assertEquals(body, feedbackBodyWithCrashReport(body, "trace", "Zaznam:", maxBody))
  }
}
