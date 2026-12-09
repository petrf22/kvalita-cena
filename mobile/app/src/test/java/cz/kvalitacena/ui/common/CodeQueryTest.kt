package cz.kvalitacena.ui.common

import org.junit.Assert.assertEquals
import org.junit.Test

class CodeQueryTest {
  @Test
  fun `globální EAN-13 s mezerami okolo je Ean`() {
    assertEquals(CodeQuery.Ean("8594001234585"), classifyCodeQuery(" 8594001234585 "))
  }

  @Test
  fun `etiketa z váhy s prefixem 2 je ScaleCode`() {
    assertEquals(CodeQuery.ScaleCode, classifyCodeQuery("2000000000008"))
  }

  @Test
  fun `číslo se špatnou kontrolní číslicí je Text`() {
    assertEquals(CodeQuery.Text, classifyCodeQuery("8594001234586"))
  }

  @Test
  fun `název je Text`() {
    assertEquals(CodeQuery.Text, classifyCodeQuery("mléko"))
  }
}
