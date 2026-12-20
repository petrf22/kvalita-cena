package cz.kvalitacena.service;

import cz.kvalitacena.config.FeedbackProperties;
import cz.kvalitacena.config.OtpProperties;
import cz.kvalitacena.db.repo.FeedbackMessageRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.MailSendException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;

import java.time.OffsetDateTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** Souhrn zpětné vazby pro správce: jen když něco přibylo, jen počty, nic o uživateli ani obsahu. */
@ExtendWith(MockitoExtension.class)
class FeedbackDigestNotifierTest {

  private static final String ADMIN = "spravce@example.com";

  @Mock private FeedbackMessageRepository messageRepository;
  @Mock private JavaMailSender javaMailSender;
  @Mock private ObjectProvider<JavaMailSender> javaMailSenderProvider;

  private FeedbackProperties feedbackProperties;
  private FeedbackDigestNotifier notifier;

  @BeforeEach
  void setUp() {
    feedbackProperties = new FeedbackProperties();
    feedbackProperties.setNotifyEmail(ADMIN);
    OtpProperties otpProperties = new OtpProperties();
    otpProperties.setMailEnabled(true);
    otpProperties.setMailFrom("KvalitaACena <kontakt@kvalitacena.cz>");
    lenient().when(javaMailSenderProvider.getIfAvailable()).thenReturn(javaMailSender);
    notifier = new FeedbackDigestNotifier(messageRepository, feedbackProperties, otpProperties,
        javaMailSenderProvider, Runnable::run);
  }

  @Test
  void sendsCountsOnlyWhenSomethingArrived() {
    when(messageRepository.markUndigested(any(OffsetDateTime.class))).thenReturn(counts(3, 1));
    when(messageRepository.countUnreadTotalForAdmin()).thenReturn(4L);

    notifier.sendDigest();

    ArgumentCaptor<SimpleMailMessage> captor = ArgumentCaptor.forClass(SimpleMailMessage.class);
    verify(javaMailSender).send(captor.capture());
    SimpleMailMessage message = captor.getValue();
    assertThat(message.getTo()).containsExactly(ADMIN);
    assertThat(message.getText()).contains("nová vlákna: 1").contains("zprávy od uživatelů: 3")
        .contains("celkem: 4");
    verify(messageRepository, never()).unmarkDigested(any());
  }

  @Test
  void nothingNewSendsNothing() {
    when(messageRepository.markUndigested(any(OffsetDateTime.class))).thenReturn(counts(0, 0));
    notifier.sendDigest();
    verify(javaMailSender, never()).send(any(SimpleMailMessage.class));
  }

  @Test
  void failedSendReturnsTheMarkSoTheNextDigestCountsTheMessagesAgain() {
    ArgumentCaptor<OffsetDateTime> mark = ArgumentCaptor.forClass(OffsetDateTime.class);
    when(messageRepository.markUndigested(mark.capture())).thenReturn(counts(2, 1));
    doThrow(new MailSendException("SMTP nedostupný")).when(javaMailSender).send(any(SimpleMailMessage.class));

    notifier.sendDigest();

    verify(messageRepository).unmarkDigested(mark.getValue());
  }

  @Test
  void withoutAddressNothingIsQueried() {
    feedbackProperties.setNotifyEmail(" ");
    notifier.sendDigest();
    verifyNoInteractions(messageRepository, javaMailSender);
  }

  private static List<Object[]> counts(long messages, long threads) {
    List<Object[]> rows = new java.util.ArrayList<>();
    rows.add(new Object[] {messages, threads});
    return rows;
  }
}
