package com.afab.notification;

import com.afab.common.exception.ResourceNotFoundException;
import com.afab.mail.EmailService;
import com.afab.notification.dto.NotificationDTO;
import com.afab.notification.dto.NotificationsResponse;
import com.afab.user.User;
import com.afab.user.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
public class NotificationService {

    private static final Logger log = LoggerFactory.getLogger(NotificationService.class);

    private final NotificationRepository notificationRepository;
    private final UserRepository userRepository;
    private final EmailService emailService;

    public NotificationService(
            NotificationRepository notificationRepository,
            UserRepository userRepository,
            EmailService emailService
    ) {
        this.notificationRepository = notificationRepository;
        this.userRepository = userRepository;
        this.emailService = emailService;
    }

    @Transactional
    public void notifyUser(
            User user,
            String type,
            String severity,
            String title,
            String message,
            String actionUrl,
            boolean sendEmail
    ) {
        if (user == null || user.getId() == null) {
            return;
        }
        Notification notification = new Notification(user, type, severity, title, null, message, null, actionUrl);
        notificationRepository.save(notification);

        if (sendEmail && user.getEmail() != null && !user.getEmail().isBlank()) {
            try {
                String accent = switch (severity != null ? severity.toUpperCase() : "INFO") {
                    case "ERROR" -> "#DC2626";
                    case "WARNING" -> "#F59E0B";
                    case "SUCCESS" -> "#10B981";
                    default -> "#7C3AED";
                };
                emailService.sendBillingNotification(
                        user.getEmail(),
                        user.getFirstName(),
                        "AFAB — " + title,
                        title,
                        message,
                        "Review Subscription",
                        actionUrl != null ? actionUrl : "/dashboard/settings/subscription",
                        accent
                );
            } catch (Exception e) {
                log.warn("Non-fatal failure sending billing email ({}) to {}: {}", type, user.getEmail(), e.getMessage());
            }
        }
    }

    @Transactional
    public void notifyUserBilingual(
            User user,
            String type,
            String severity,
            String titleEn,
            String titleAr,
            String messageEn,
            String messageAr,
            String actionUrl
    ) {
        if (user == null || user.getId() == null) {
            return;
        }
        Notification notification = new Notification(
                user, type, severity, titleEn, titleAr, messageEn, messageAr, actionUrl
        );
        notificationRepository.save(notification);
    }

    @Async("aiIndexExecutor")
    public void sendPulseDigestEmailAsync(
            String toEmail,
            String firstName,
            String businessName,
            List<String> alertSummaries,
            String lang
    ) {
        if (toEmail == null || toEmail.isBlank() || alertSummaries == null || alertSummaries.isEmpty()) {
            return;
        }
        try {
            emailService.sendPulseHighAlertDigest(toEmail, firstName, businessName, alertSummaries, lang);
        } catch (Exception e) {
            log.warn("Non-fatal failure sending Pulse high-alert digest email to {}: {}", toEmail, e.getMessage());
        }
    }

    @Async("aiIndexExecutor")
    public void sendFxAlertEmailAsync(
            String toEmail,
            String firstName,
            String businessName,
            String alertTitle,
            String alertMessage,
            String lang
    ) {
        if (toEmail == null || toEmail.isBlank() || alertTitle == null || alertTitle.isBlank()) {
            return;
        }
        try {
            emailService.sendFxAlertEmail(toEmail, firstName, businessName, alertTitle, alertMessage, lang);
        } catch (Exception e) {
            log.warn("Non-fatal failure sending FX alert email to {}: {}", toEmail, e.getMessage());
        }
    }

    @Transactional(readOnly = true)
    public NotificationsResponse getNotifications(String userEmail) {
        return getNotifications(userEmail, "en");
    }

    @Transactional(readOnly = true)
    public NotificationsResponse getNotifications(String userEmail, String lang) {
        boolean isAr = lang != null && lang.trim().toLowerCase(Locale.ROOT).startsWith("ar");
        User user = userRepository.findByEmail(userEmail)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + userEmail));
        List<NotificationDTO> dtos = notificationRepository
                .findTop30ByUserIdAndDismissedAtIsNullOrderByCreatedAtDesc(user.getId())
                .stream()
                .map(n -> toDTO(n, isAr))
                .toList();
        long unreadCount = notificationRepository.countByUserIdAndReadAtIsNullAndDismissedAtIsNull(user.getId());
        return new NotificationsResponse(unreadCount, dtos);
    }

    @Transactional
    public NotificationsResponse markAsRead(String userEmail, UUID notificationId) {
        return markAsRead(userEmail, notificationId, "en");
    }

    @Transactional
    public NotificationsResponse markAsRead(String userEmail, UUID notificationId, String lang) {
        User user = userRepository.findByEmail(userEmail)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + userEmail));
        Notification n = notificationRepository.findByIdAndUserIdAndDismissedAtIsNull(notificationId, user.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Notification not found"));
        if (n.getReadAt() == null) {
            n.setReadAt(Instant.now());
            notificationRepository.save(n);
        }
        return getNotifications(userEmail, lang);
    }

    @Transactional
    public NotificationsResponse markAllAsRead(String userEmail) {
        return markAllAsRead(userEmail, "en");
    }

    @Transactional
    public NotificationsResponse markAllAsRead(String userEmail, String lang) {
        User user = userRepository.findByEmail(userEmail)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + userEmail));
        notificationRepository.markAllReadByUserId(user.getId(), Instant.now());
        return getNotifications(userEmail, lang);
    }

    @Transactional
    public NotificationsResponse dismissNotification(String userEmail, UUID notificationId, String lang) {
        User user = userRepository.findByEmail(userEmail)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + userEmail));
        Notification n = notificationRepository.findByIdAndUserIdAndDismissedAtIsNull(notificationId, user.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Notification not found"));
        Instant now = Instant.now();
        if (n.getReadAt() == null) {
            n.setReadAt(now);
        }
        n.setDismissedAt(now);
        notificationRepository.save(n);
        return getNotifications(userEmail, lang);
    }

    @Transactional
    public NotificationsResponse clearReadNotifications(String userEmail, String lang) {
        User user = userRepository.findByEmail(userEmail)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + userEmail));
        notificationRepository.dismissAllReadByUserId(user.getId(), Instant.now());
        return getNotifications(userEmail, lang);
    }

    private NotificationDTO toDTO(Notification n, boolean isAr) {
        String title = n.getTitle();
        String message = n.getMessage();
        if (isAr) {
            if (n.getTitleAr() != null && !n.getTitleAr().isBlank()) {
                title = n.getTitleAr();
            } else if ("TRIAL_EXPIRING".equalsIgnoreCase(n.getType())) {
                title = "تنتهي تجربتك المجانية لخطة Plus قريباً";
            } else if ("TRIAL_STARTED".equalsIgnoreCase(n.getType())) {
                title = "بدأت تجربتك المجانية لخطة Plus لمدة 7 أيام";
            } else if ("GRACE_PERIOD_EXPIRING".equalsIgnoreCase(n.getType())) {
                title = "تنبيه عاجل: مهلة الدفع تنتهي خلال 24 ساعة";
            }

            if (n.getMessageAr() != null && !n.getMessageAr().isBlank()) {
                message = n.getMessageAr();
            } else if ("TRIAL_EXPIRING".equalsIgnoreCase(n.getType())) {
                message = "تنتهي تجربتك المجانية لخطة Plus خلال 48 ساعة. سيتجدد اشتراكك تلقائياً ما لم تقم بالإلغاء قبل ذلك.";
            } else if ("TRIAL_STARTED".equalsIgnoreCase(n.getType())) {
                message = "مرحباً بك في AFAB Plus! يمكنك إدارة ما يصل إلى 3 شركات مجاناً خلال فترة التجربة لمدة 7 أيام.";
            } else if ("GRACE_PERIOD_EXPIRING".equalsIgnoreCase(n.getType())) {
                message = "تنتهي مهلة السماح للدفع الفاشل خلال أقل من 24 ساعة. يرجى تحديث وسيلة الدفع لتجنب التراجع إلى الخطة المجانية.";
            }
        }
        return new NotificationDTO(
                n.getId(),
                n.getType(),
                n.getSeverity(),
                title,
                message,
                n.getActionUrl(),
                n.getReadAt(),
                n.getCreatedAt()
        );
    }
}
