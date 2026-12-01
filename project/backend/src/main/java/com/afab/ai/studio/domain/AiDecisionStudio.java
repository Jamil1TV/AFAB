package com.afab.ai.studio.domain;

import com.afab.business.Business;
import com.afab.common.entity.BaseEntity;
import com.afab.user.User;
import jakarta.persistence.*;

import java.util.UUID;

@Entity
@Table(name = "ai_decision_studios")
public class AiDecisionStudio extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "business_id", nullable = false)
    private Business business;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_by_user_id", nullable = false)
    private User createdBy;

    @Column(nullable = false, length = 180)
    private String name;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "base_currency", nullable = false, length = 3)
    private String baseCurrency = "USD";

    @Column(name = "source_type", nullable = false, length = 32)
    private String sourceType = "BLANK";

    @Column(name = "template_key", length = 64)
    private String templateKey;

    @Column(name = "active_version_id")
    private UUID activeVersionId;

    @Column(name = "draft_graph_json", nullable = false, columnDefinition = "TEXT")
    private String draftGraphJson = "{}";

    @Column(name = "draft_version", nullable = false)
    private int draftVersion = 1;

    @Version
    @Column(name = "row_version", nullable = false)
    private Long rowVersion = 0L;

    @Column(nullable = false)
    private boolean pinned = false;

    @Column(nullable = false)
    private boolean archived = false;

    public AiDecisionStudio() {}

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }

    public Business getBusiness() { return business; }
    public void setBusiness(Business business) { this.business = business; }

    public User getCreatedBy() { return createdBy; }
    public void setCreatedBy(User createdBy) { this.createdBy = createdBy; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }

    public String getBaseCurrency() { return baseCurrency; }
    public void setBaseCurrency(String baseCurrency) { this.baseCurrency = baseCurrency; }

    public String getSourceType() { return sourceType; }
    public void setSourceType(String sourceType) { this.sourceType = sourceType; }

    public String getTemplateKey() { return templateKey; }
    public void setTemplateKey(String templateKey) { this.templateKey = templateKey; }

    public UUID getActiveVersionId() { return activeVersionId; }
    public void setActiveVersionId(UUID activeVersionId) { this.activeVersionId = activeVersionId; }

    public String getDraftGraphJson() { return draftGraphJson; }
    public void setDraftGraphJson(String draftGraphJson) { this.draftGraphJson = draftGraphJson; }

    public int getDraftVersion() { return draftVersion; }
    public void setDraftVersion(int draftVersion) { this.draftVersion = draftVersion; }

    public Long getRowVersion() { return rowVersion; }
    public void setRowVersion(Long rowVersion) { this.rowVersion = rowVersion; }

    public boolean isPinned() { return pinned; }
    public void setPinned(boolean pinned) { this.pinned = pinned; }

    public boolean isArchived() { return archived; }
    public void setArchived(boolean archived) { this.archived = archived; }
}
