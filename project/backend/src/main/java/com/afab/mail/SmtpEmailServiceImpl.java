package com.afab.mail;

import com.afab.security.LogSanitizer;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.web.util.HtmlUtils;

/**
 * SMTP Email Service Implementation — uses Spring's JavaMailSender.
 *
 * This implementation works with any standard SMTP server:
 * - Gmail SMTP (production / development)
 * - Mailtrap (testing)
 * - Any SMTP relay (SendGrid, AWS SES SMTP, etc.)
 */
@Service
public class SmtpEmailServiceImpl implements EmailService {

    private static final Logger log = LoggerFactory.getLogger(SmtpEmailServiceImpl.class);

    private final JavaMailSender mailSender;
    private final MailHealthMonitor mailHealthMonitor;

    @Value("${afab.mail.from:no-reply@example.com}")
    private String fromAddress;

    @Value("${afab.mail.from-name:AFAB}")
    private String fromName;

    @Value("${afab.frontend-url:http://localhost:3000}")
    private String frontendUrl;

    @Value("${afab.mail.max-attempts:3}")
    private int maxAttempts;

    @Value("${afab.mail.retry-backoff-ms:1000}")
    private long retryBackoffMs;

    public SmtpEmailServiceImpl(JavaMailSender mailSender, MailHealthMonitor mailHealthMonitor) {
        this.mailSender = mailSender;
        this.mailHealthMonitor = mailHealthMonitor;
    }

    @Override
    public void sendVerificationOtp(String to, String firstName, String otpCode) {
        String subject = "Verify your AFAB account";
        String html = buildOtpEmailTemplate(
                firstName,
                "Verify Your Email Address",
                "Welcome to AFAB! Use the code below to verify your email address and activate your account.",
                otpCode,
                "This code expires in 15 minutes. If you didn't create an AFAB account, please ignore this email.",
                "#6C3AED" // Purple accent
        );
        sendHtmlEmail(to, subject, html);
        log.info("Verification OTP email dispatched to {}", LogSanitizer.maskEmail(to));
    }

    @Override
    public void sendVerificationLink(String to, String firstName, String link) {
        String subject = "Verify your AFAB account";
        String html = buildLinkEmailTemplate(
                firstName,
                "Verify Your Email Address",
                "Welcome to AFAB! Click the button below to verify your email address and activate your account.",
                "Verify Email",
                link,
                "This link expires in 15 minutes. If you didn't create an AFAB account, please ignore this email.",
                "#6C3AED"
        );
        sendHtmlEmail(to, subject, html);
        log.info("Verification link email dispatched to {}", LogSanitizer.maskEmail(to));
    }

    @Override
    public void sendPasswordResetOtp(String to, String firstName, String otpCode) {
        String subject = "Reset your AFAB password";
        String html = buildOtpEmailTemplate(
                firstName,
                "Password Reset Request",
                "We received a request to reset your AFAB account password. Use the code below to proceed.",
                otpCode,
                "This code expires in 15 minutes. If you didn't request a password reset, your account is safe — just ignore this email.",
                "#DC2626" // Red accent for urgency
        );
        sendHtmlEmail(to, subject, html);
        log.info("Password reset OTP email dispatched to {}", LogSanitizer.maskEmail(to));
    }

    @Override
    public void sendPasswordResetLink(String to, String firstName, String link) {
        String subject = "Reset your AFAB password";
        String html = buildLinkEmailTemplate(
                firstName,
                "Password Reset Request",
                "We received a request to reset your AFAB account password. Click the button below to set a new password.",
                "Reset Password",
                link,
                "This link expires in 15 minutes. If you didn't request a password reset, your account is safe — just ignore this email.",
                "#DC2626"
        );
        sendHtmlEmail(to, subject, html);
        log.info("Password reset link email dispatched to {}", LogSanitizer.maskEmail(to));
    }

    @Override
    public void sendSecurityAlert(String to, String firstName, String subject, String message) {
        String html = buildLinkEmailTemplate(
                firstName,
                "Security Alert",
                message,
                "Review Account",
                frontendUrl + "/dashboard/settings",
                "If this wasn't you, please change your password immediately and contact support.",
                "#F59E0B" // Amber for warning
        );
        sendHtmlEmail(to, "⚠️ " + subject, html);
        log.info("Security alert email dispatched to {}", LogSanitizer.maskEmail(to));
    }

    @Override
    public void sendBillingNotification(
            String to,
            String firstName,
            String subject,
            String title,
            String message,
            String ctaLabel,
            String ctaUrl,
            String accentColor
    ) {
        String safeFirstName = (firstName != null && !firstName.isBlank()) ? firstName : "there";
        String resolvedUrl = (ctaUrl != null && ctaUrl.startsWith("http"))
                ? ctaUrl
                : frontendUrl + "/en" + (ctaUrl != null && !ctaUrl.isBlank() ? ctaUrl : "/dashboard/settings/subscription");
        String resolvedLabel = (ctaLabel != null && !ctaLabel.isBlank()) ? ctaLabel : "Manage Subscription";
        String resolvedAccent = (accentColor != null && !accentColor.isBlank()) ? accentColor : "#7C3AED";
        String html = buildLinkEmailTemplate(
                safeFirstName,
                title,
                message,
                resolvedLabel,
                resolvedUrl,
                "You can review your AFAB subscription, invoices, and business allocations anytime in Billing Settings.",
                resolvedAccent
        );
        sendHtmlEmail(to, subject, html);
        log.info("Billing notification dispatched to {}: {}", LogSanitizer.maskEmail(to), LogSanitizer.sanitizeMessage(subject));
    }

    @Override
    public void sendPulseHighAlertDigest(
            String to,
            String firstName,
            String businessName,
            java.util.List<String> alertSummaries,
            String lang
    ) {
        if (alertSummaries == null || alertSummaries.isEmpty()) {
            return;
        }
        boolean isAr = lang != null && lang.trim().toLowerCase(java.util.Locale.ROOT).startsWith("ar");
        String safeFirstName = (firstName != null && !firstName.isBlank()) ? firstName : (isAr ? "عزيزي المستخدم" : "there");
        String safeBiz = (businessName != null && !businessName.isBlank()) ? businessName : "AFAB";
        int count = alertSummaries.size();

        String subject = isAr
                ? ("🚨 نبض AFAB: " + count + " تنبيهات مالية عالية الأهمية — " + safeBiz)
                : ("🚨 AFAB Pulse: " + count + " High-Priority Financial Alert" + (count > 1 ? "s" : "") + " — " + safeBiz);
        String title = isAr
                ? ("تنبيهات مالية عالية الأهمية (" + count + ")")
                : (count + " High-Priority Financial Alert" + (count > 1 ? "s" : ""));
        StringBuilder body = new StringBuilder();
        body.append(isAr
                ? ("رصد نبض AFAB إشارات مالية تتطلب مراجعتك الفورية في حساب " + safeBiz + ":\n")
                : ("AFAB Pulse detected high-priority financial signals in " + safeBiz + ":\n"));
        for (String line : alertSummaries) {
            body.append("\n• ").append(line);
        }
        String ctaLabel = isAr ? "مراجعة نبض AFAB" : "Open AFAB Pulse";
        String ctaUrl = frontendUrl + (isAr ? "/ar/dashboard/pulse" : "/en/dashboard/pulse");
        String footer = isAr
                ? "تم إرسال هذا التنبيه تلقائياً لعدم تكرار إزعاجك إلا عند تغيّر المؤشرات المالية."
                : "This alert is deduplicated per signal and only re-sent if the underlying ledger evidence changes.";

        String html = buildLinkEmailTemplate(
                safeFirstName,
                title,
                body.toString(),
                ctaLabel,
                ctaUrl,
                footer,
                "#DC2626",
                isAr
        );
        sendHtmlEmail(to, subject, html);
        log.info("Pulse high-alert digest email dispatched to {} ({} alerts)", LogSanitizer.maskEmail(to), count);
    }

    @Override
    public void sendFxAlertEmail(
            String to,
            String firstName,
            String businessName,
            String alertTitle,
            String alertMessage,
            String lang
    ) {
        if (alertTitle == null || alertTitle.isBlank()) {
            return;
        }
        boolean isAr = lang != null && lang.trim().toLowerCase(java.util.Locale.ROOT).startsWith("ar");
        String safeFirstName = (firstName != null && !firstName.isBlank()) ? firstName : (isAr ? "عزيزي المستخدم" : "there");
        String safeBiz = (businessName != null && !businessName.isBlank()) ? businessName : "AFAB";

        String subject = isAr
                ? ("💱 تنبيه أسعار الصرف من AFAB: " + alertTitle + " — " + safeBiz)
                : ("💱 AFAB FX Alert: " + alertTitle + " — " + safeBiz);
        String ctaLabel = isAr ? "مراجعة ذكاء العملات" : "Open Currency Intelligence";
        String ctaUrl = frontendUrl + (isAr ? "/ar/dashboard/currencies" : "/en/dashboard/currencies");
        String footer = isAr
                ? "تم إرسال هذا التنبيه بناءً على قواعد مراقبة العملات وتقلبات الصرف الخاصة بشركتك."
                : "This alert was triggered by your AFAB Currency Intelligence monitoring rules.";

        String html = buildLinkEmailTemplate(
                safeFirstName,
                alertTitle,
                alertMessage,
                ctaLabel,
                ctaUrl,
                footer,
                "#D97706",
                isAr
        );
        sendHtmlEmail(to, subject, html);
        log.info("FX alert email dispatched to {}", LogSanitizer.maskEmail(to));
    }

    // ═══════════════════════════════════════════════════════════════
    // Private Helpers
    // ═══════════════════════════════════════════════════════════════

    /**
     * Sends an HTML email, retrying transient failures (timeouts, dropped connections) with backoff.
     * Authentication failures are NOT retried — they never fix themselves and need a new password.
     *
     * @throws EmailDeliveryException if the email could not be delivered after all attempts.
     *         (Previously failures were swallowed, so users silently never got their code.)
     */
    private void sendHtmlEmail(String to, String subject, String htmlContent) {
        Exception lastFailure = null;
        for (int attempt = 1; attempt <= maxAttempts; attempt++) {
            try {
                MimeMessage message = mailSender.createMimeMessage();
                MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
                helper.setFrom(fromAddress, fromName);
                helper.setTo(to);
                helper.setSubject(subject);
                helper.setText(htmlContent, true);
                mailSender.send(message);
                mailHealthMonitor.recordSuccess();
                log.info("Email successfully dispatched to {}{}", LogSanitizer.maskEmail(to), attempt > 1 ? " (attempt " + attempt + ")" : "");
                return;
            } catch (Exception e) {
                lastFailure = e;
                boolean authFailure = MailHealthMonitor.isAuthenticationFailure(e);
                log.warn("SMTP delivery to {} failed (attempt {}/{}): {}",
                        LogSanitizer.maskEmail(to), attempt, maxAttempts, LogSanitizer.sanitizeMessage(e.getMessage()));
                if (authFailure || attempt == maxAttempts) {
                    break;
                }
                try {
                    Thread.sleep(retryBackoffMs * attempt);
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                    break;
                }
            }
        }
        mailHealthMonitor.recordFailure(lastFailure);
        throw new EmailDeliveryException("Failed to deliver email to " + to, lastFailure,
                MailHealthMonitor.isAuthenticationFailure(lastFailure));
    }

    // ═══════════════════════════════════════════════════════════════
    // Beautiful, Responsive HTML Email Templates
    // ═══════════════════════════════════════════════════════════════

    private String buildOtpEmailTemplate(String firstName, String title, String description, String otpCode, String footer, String accentColor) {
        return """
                <!DOCTYPE html>
                <html lang="en">
                <head>
                    <meta charset="UTF-8">
                    <meta name="viewport" content="width=device-width, initial-scale=1.0">
                    <title>%s</title>
                </head>
                <body style="margin:0;padding:0;background-color:#f4f4f7;font-family:'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;">
                    <table role="presentation" width="100%%" cellpadding="0" cellspacing="0" style="background-color:#f4f4f7;padding:40px 20px;">
                        <tr>
                            <td align="center">
                                <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="background-color:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
                                    <!-- Header -->
                                    <tr>
                                        <td style="background:linear-gradient(135deg,%s,#1e1b4b);padding:40px 40px 30px;text-align:center;">
                                            <h1 style="color:#ffffff;font-size:28px;font-weight:700;margin:0;letter-spacing:-0.5px;">AFAB</h1>
                                            <p style="color:rgba(255,255,255,0.8);font-size:13px;margin:8px 0 0;letter-spacing:1px;">AI Finance Assistant for Business</p>
                                        </td>
                                    </tr>
                                    <!-- Body -->
                                    <tr>
                                        <td style="padding:40px;">
                                            <h2 style="color:#1a1a2e;font-size:22px;font-weight:600;margin:0 0 12px;">%s</h2>
                                            <p style="color:#4a4a68;font-size:15px;line-height:1.6;margin:0 0 32px;">Hi %s,<br><br>%s</p>
                
                                            <!-- OTP Code Box -->
                                            <table role="presentation" width="100%%" cellpadding="0" cellspacing="0">
                                                <tr>
                                                    <td align="center">
                                                        <div style="background-color:#f8f7ff;border:2px dashed %s;border-radius:12px;padding:24px 40px;display:inline-block;">
                                                            <span style="font-size:36px;font-weight:700;letter-spacing:12px;color:#1a1a2e;font-family:'Courier New',monospace;">%s</span>
                                                        </div>
                                                    </td>
                                                </tr>
                                            </table>
                
                                            <p style="color:#8c8ca1;font-size:13px;line-height:1.5;margin:32px 0 0;text-align:center;">%s</p>
                                        </td>
                                    </tr>
                                    <!-- Footer -->
                                    <tr>
                                        <td style="background-color:#f8f7ff;padding:24px 40px;text-align:center;border-top:1px solid #eeeef2;">
                                            <p style="color:#8c8ca1;font-size:12px;margin:0;">© 2026 AFAB. All rights reserved.</p>
                                            <p style="color:#8c8ca1;font-size:11px;margin:8px 0 0;">This is an automated message. Please do not reply.</p>
                                        </td>
                                    </tr>
                                </table>
                            </td>
                        </tr>
                    </table>
                </body>
                </html>
                """.formatted(
                        HtmlUtils.htmlEscape(title),
                        accentColor,
                        HtmlUtils.htmlEscape(title),
                        HtmlUtils.htmlEscape(firstName != null ? firstName : ""),
                        HtmlUtils.htmlEscape(description),
                        accentColor,
                        HtmlUtils.htmlEscape(otpCode),
                        HtmlUtils.htmlEscape(footer));
    }

    private String buildLinkEmailTemplate(String firstName, String title, String description, String buttonText, String buttonUrl, String footer, String accentColor) {
        return buildLinkEmailTemplate(firstName, title, description, buttonText, buttonUrl, footer, accentColor, false);
    }

    private String buildLinkEmailTemplate(String firstName, String title, String description, String buttonText, String buttonUrl, String footer, String accentColor, boolean rtl) {
        String safeUrl = HtmlUtils.htmlEscape(buttonUrl);
        String escapedDesc = HtmlUtils.htmlEscape(description).replace("\n", "<br>");
        String greetingPrefix = rtl ? "مرحباً " : "Hi ";
        String fallbackLabel = rtl ? "إذا لم يعمل الزر، انسخ هذا الرابط:" : "If the button doesn't work, copy this link:";
        String footerCopy = rtl ? "© 2026 AFAB. جميع الحقوق محفوظة." : "© 2026 AFAB. All rights reserved.";
        String dirAttr = rtl ? "dir=\"rtl\" lang=\"ar\"" : "lang=\"en\"";
        return """
                <!DOCTYPE html>
                <html %s>
                <head>
                    <meta charset="UTF-8">
                    <meta name="viewport" content="width=device-width, initial-scale=1.0">
                    <title>%s</title>
                </head>
                <body style="margin:0;padding:0;background-color:#f4f4f7;font-family:'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;">
                    <table role="presentation" width="100%%" cellpadding="0" cellspacing="0" style="background-color:#f4f4f7;padding:40px 20px;">
                        <tr>
                            <td align="center">
                                <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="background-color:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
                                    <!-- Header -->
                                    <tr>
                                        <td style="background:linear-gradient(135deg,%s,#1e1b4b);padding:40px 40px 30px;text-align:center;">
                                            <h1 style="color:#ffffff;font-size:28px;font-weight:700;margin:0;letter-spacing:-0.5px;">AFAB</h1>
                                            <p style="color:rgba(255,255,255,0.8);font-size:13px;margin:8px 0 0;letter-spacing:1px;">AI Finance Assistant for Business</p>
                                        </td>
                                    </tr>
                                    <!-- Body -->
                                    <tr>
                                        <td style="padding:40px;">
                                            <h2 style="color:#1a1a2e;font-size:22px;font-weight:600;margin:0 0 12px;">%s</h2>
                                            <p style="color:#4a4a68;font-size:15px;line-height:1.6;margin:0 0 32px;">%s%s,<br><br>%s</p>
                
                                            <!-- CTA Button -->
                                            <table role="presentation" width="100%%" cellpadding="0" cellspacing="0">
                                                <tr>
                                                    <td align="center">
                                                        <a href="%s" target="_blank" style="display:inline-block;background-color:%s;color:#ffffff;font-size:16px;font-weight:600;padding:14px 40px;border-radius:8px;text-decoration:none;letter-spacing:0.3px;">%s</a>
                                                    </td>
                                                </tr>
                                            </table>
                
                                            <p style="color:#8c8ca1;font-size:13px;line-height:1.5;margin:32px 0 0;text-align:center;">%s</p>
                                            <p style="color:#b0b0c0;font-size:11px;line-height:1.5;margin:16px 0 0;text-align:center;word-break:break-all;">%s<br>%s</p>
                                        </td>
                                    </tr>
                                    <!-- Footer -->
                                    <tr>
                                        <td style="background-color:#f8f7ff;padding:24px 40px;text-align:center;border-top:1px solid #eeeef2;">
                                            <p style="color:#8c8ca1;font-size:12px;margin:0;">%s</p>
                                        </td>
                                    </tr>
                                </table>
                            </td>
                        </tr>
                    </table>
                </body>
                </html>
                """.formatted(
                        dirAttr,
                        HtmlUtils.htmlEscape(title),
                        accentColor,
                        HtmlUtils.htmlEscape(title),
                        greetingPrefix,
                        HtmlUtils.htmlEscape(firstName != null ? firstName : ""),
                        escapedDesc,
                        safeUrl,
                        accentColor,
                        HtmlUtils.htmlEscape(buttonText),
                        HtmlUtils.htmlEscape(footer),
                        fallbackLabel,
                        safeUrl,
                        footerCopy);
    }
}
