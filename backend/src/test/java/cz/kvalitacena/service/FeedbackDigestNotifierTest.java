package cz.kvalitacena.service;

import cz.kvalitacena.config.FeedbackProperties;
import cz.kvalitacena.config.OtpProperties;
import cz.kvalitacena.db.repo.FeedbackMessageRepository;
import cz.kvalitacena.db.repo.FeedbackThreadRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;

import java.time.OffsetDateTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** Souhrn zpětné vazby pro správce: jen když něco přibylo, jen počty, nic o uživateli ani obsahu. */
@ExtendWith(MockitoExtension.class)
class FeedbackDigestNotifierTest {

  private static final String ADMIN = "spravce@example.com";

  @Mock private FeedbackThreadRepository threadRepository;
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
    notifier = new FeedbackDigestNotifier(threadRepository, messageRepository, feedbackProperties, otpProperties,
        javaMailSenderProvider, Runnable::run);
  }

  @Test
  void sendsCountsOnlyWhenSomethingArrived() {
    when(messageRepository.countUserMessagesAfter(any(OffsetDateTime.class))).thenReturn(3L);
    when(threadRepository.countByCreatedAtAfter(any(OffsetDateTime.class))).thenReturn(1L);
    when(messageRepository.countUnreadTotalForAdmin()).thenReturn(4L);

    notifier.sendDigest();

    ArgumentCaptor<SimpleMailMessage> captor = ArgumentCaptor.forClass(SimpleMailMessage.class);
    verify(javaMailSender).send(captor.capture());
    SimpleMailMessage message = captor.getValue();
    assertThat(message.getTo()).containsExactly(ADMIN);
    assertThat(message.getText()).contains("nová vlákna: 1").contains("zprávy od uživatelů: 3")
        .contains("celkem: 4");
  }

  @Test
  void nothingNewSendsNothing() {
    when(messageRepository.countUserMessagesAfter(any(OffsetDateTime.class))).thenReturn(0L);
    notifier.sendDigest();
    verify(javaMailSender, never()).send(any(SimpleMailMessage.class));
  }

  @Test
  void secondRunCountsOnlySinceThePreviousOne() {
    ArgumentCaptor<OffsetDateTime> since = ArgumentCaptor.forClass(OffsetDateTime.class);
    when(messageRepository.countUserMessagesAfter(since.capture())).thenReturn(0L);
    notifier.sendDigest();
    notifier.sendDigest();
    verify(messageRepository, times(2)).countUserMessagesAfter(any());
    assertThat(since.getAllValues().get(1)).isAfter(since.getAllValues().get(0));
  }

  @Test
  void withoutAddressNothingIsQueried() {
    feedbackProperties.setNotifyEmail(" ");
    notifier.sendDigest();
    verifyNoInteractions(messageRepository, threadRepository, javaMailSender);
  }
}
