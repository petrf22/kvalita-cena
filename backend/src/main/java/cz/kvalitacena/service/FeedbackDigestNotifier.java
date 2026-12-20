package cz.kvalitacena.service;

import cz.kvalitacena.config.FeedbackProperties;
import cz.kvalitacena.config.OtpProperties;
import cz.kvalitacena.db.repo.FeedbackMessageRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.task.TaskExecutor;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;

/**
 * Souhrnný e-mail správci o nových zprávách ve zpětné vazbě — nejvýš jednou za
 * {@code app.feedback.notify-interval} a jen když něco přibylo. Vzor {@link ReceiptQueueNotifier}
 * (stejný SMTP, přepínač i executor), text česky natvrdo, protože je jen pro provozovatele.
 *
 * <p>Nese jen počty — žádný předmět, text ani pseudonym (docs/soukromi.md, „Zpětná vazba"):
 * e-mail leží mimo appku a retence se na něj nevztahuje. Bez {@code app.feedback.notify-email}
 * se neposílá nic.
 *
 * <p>Co už v souhrnu bylo, drží značka {@code core.feedback_message.digested_at}, ne hodiny appky:
 * {@code created_at} se nastavuje před commitem, takže okno „od minulé kontroly" by zprávu
 * commitnutou až po dotazu navždy vynechalo. Značka se zapíše jen commitnutým zprávám a při
 * neúspěšném odeslání se vrátí — výpadek SMTP souhrn jen odloží, neztratí.
 */
@Slf4j
@Service
public class FeedbackDigestNotifier {

  private final FeedbackMessageRepository messageRepository;
  private final FeedbackProperties feedbackProperties;
  private final OtpProperties otpProperties;
  private final ObjectProvider<JavaMailSender> javaMailSender;
  private final TaskExecutor mailExecutor;

  public FeedbackDigestNotifier(FeedbackMessageRepository messageRepository, FeedbackProperties feedbackProperties,
      OtpProperties otpProperties, ObjectProvider<JavaMailSender> javaMailSender,
      @Qualifier("mailTaskExecutor") TaskExecutor mailExecutor) {
    this.messageRepository = messageRepository;
    this.feedbackProperties = feedbackProperties;
    this.otpProperties = otpProperties;
    this.javaMailSender = javaMailSender;
    this.mailExecutor = mailExecutor;
  }

  @Scheduled(fixedDelayString = "${app.feedback.notify-interval}",
      initialDelayString = "${app.feedback.notify-interval}")
  @Transactional
  public synchronized void sendDigest() {
    if (!enabled()) {
      return;
    }
    // Mikrosekundy = přesnost timestamptz; značka se při vrácení porovnává rovností.
    OffsetDateTime mark = OffsetDateTime.now().truncatedTo(ChronoUnit.MICROS);
    Object[] counts = messageRepository.markUndigested(mark).getFirst();
    long newMessages = ((Number) counts[0]).longValue();
    if (newMessages == 0) {
      return;
    }
    long newThreads = ((Number) counts[1]).longValue();
    long unread = messageRepository.countUnreadTotalForAdmin();
    send(newThreads, newMessages, unread, mark);
  }

  private boolean enabled() {
    String email = feedbackProperties.getNotifyEmail();
    return email != null && !email.isBlank();
  }

  private void send(long newThreads, long newMessages, long unread, OffsetDateTime mark) {
    String text = "Ve zpětné vazbě přibylo od posledního souhrnu:\n"
        + "  nová vlákna: " + newThreads + "\n"
        + "  zprávy od uživatelů: " + newMessages + "\n"
        + "Nepřečtených zpráv celkem: " + unread + ".\n\n"
        + "Odpovídáš na webu v administraci zpětné vazby (/admin/feedback).\n"
        + "Souhrn chodí nejvýš jednou za " + feedbackProperties.getNotifyInterval().toMinutes()
        + " min (app.feedback.notify-email, docs/soukromi.md).";
    JavaMailSender sender = javaMailSender.getIfAvailable();
    if (!otpProperties.isMailEnabled() || sender == null) {
      log.info("[DEV] Souhrn zpětné vazby: {}", text);
      return;
    }
    SimpleMailMessage message = new SimpleMailMessage();
    message.setFrom(otpProperties.getMailFrom());
    message.setTo(feedbackProperties.getNotifyEmail());
    message.setSubject("Nové zprávy ve zpětné vazbě — Kvalita a cena");
    message.setText(text);
    Runnable task = () -> {
      try {
        sender.send(message);
      } catch (MailException e) {
        log.error("Souhrn zpětné vazby se neodeslal, zprávy půjdou do dalšího: {}", e.getMessage(), e);
        messageRepository.unmarkDigested(mark);
      }
    };
    // Až po commitu značky — jinak by vrácení značky při rychlém selhání nemělo co vracet.
    if (TransactionSynchronizationManager.isSynchronizationActive()) {
      TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
        @Override
        public void afterCommit() {
          mailExecutor.execute(task);
        }
      });
    } else {
      mailExecutor.execute(task);
    }
  }
}
