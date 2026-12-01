package com.afab.notification;

import com.afab.notification.dto.NotificationsResponse;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Locale;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/notifications")
public class NotificationController {

    private final NotificationService notificationService;

    public NotificationController(NotificationService notificationService) {
        this.notificationService = notificationService;
    }

    @GetMapping
    public ResponseEntity<NotificationsResponse> listNotifications(
            @RequestParam(required = false) String lang,
            @RequestHeader(value = "Accept-Language", required = false) String acceptLanguage,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                notificationService.getNotifications(authentication.getName(), resolveLang(lang, acceptLanguage))
        );
    }

    @PutMapping("/{id}/read")
    public ResponseEntity<NotificationsResponse> markAsRead(
            @PathVariable UUID id,
            @RequestParam(required = false) String lang,
            @RequestHeader(value = "Accept-Language", required = false) String acceptLanguage,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                notificationService.markAsRead(authentication.getName(), id, resolveLang(lang, acceptLanguage))
        );
    }

    @PutMapping("/read-all")
    public ResponseEntity<NotificationsResponse> markAllAsRead(
            @RequestParam(required = false) String lang,
            @RequestHeader(value = "Accept-Language", required = false) String acceptLanguage,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                notificationService.markAllAsRead(authentication.getName(), resolveLang(lang, acceptLanguage))
        );
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<NotificationsResponse> dismissNotification(
            @PathVariable UUID id,
            @RequestParam(required = false) String lang,
            @RequestHeader(value = "Accept-Language", required = false) String acceptLanguage,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                notificationService.dismissNotification(authentication.getName(), id, resolveLang(lang, acceptLanguage))
        );
    }

    @DeleteMapping("/read")
    public ResponseEntity<NotificationsResponse> clearReadNotifications(
            @RequestParam(required = false) String lang,
            @RequestHeader(value = "Accept-Language", required = false) String acceptLanguage,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                notificationService.clearReadNotifications(authentication.getName(), resolveLang(lang, acceptLanguage))
        );
    }

    private String resolveLang(String lang, String acceptLanguage) {
        if (lang != null && !lang.isBlank()) {
            return lang.trim().toLowerCase(Locale.ROOT).startsWith("ar") ? "ar" : "en";
        }
        if (acceptLanguage != null && acceptLanguage.trim().toLowerCase(Locale.ROOT).startsWith("ar")) {
            return "ar";
        }
        return "en";
    }
}
