const OFFLINE_STORAGE_KEYS = {
    DRAFTS: 'offlineDrafts',
    SYNC_QUEUE: 'syncQueue',
    SETTINGS: 'offlineSettings'
};

const DRAFT_STATUS = {
    DRAFT: 'draft',
    PUBLISHED: 'published',
    SYNCING: 'syncing',
    FAILED: 'failed'
};

class OfflineEditor {
    constructor() {
        this.autoSaveTimer = null;
        this.autoSaveInterval = 5000;
        this.currentDraftId = null;
        this.isOnline = navigator.onLine;
        this.syncQueue = [];
        this.init();
    }

    init() {
        window.addEventListener('online', () => {
            this.isOnline = true;
            this.onNetworkStatusChange(true);
        });

        window.addEventListener('offline', () => {
            this.isOnline = false;
            this.onNetworkStatusChange(false);
        });

        this.loadSyncQueue();
    }

    async saveDraft(draft, options = {}) {
        const {
            autoSave = false,
            updateStatus = null
        } = options;

        if (!draft || !draft.title) {
            return {
                success: false,
                error: '草稿标题不能为空'
            };
        }

        try {
            const result = await chrome.storage.local.get([OFFLINE_STORAGE_KEYS.DRAFTS]);
            const drafts = result[OFFLINE_STORAGE_KEYS.DRAFTS] || {};

            const draftId = draft.id || this._generateDraftId();
            const now = new Date().toISOString();

            const existingDraft = drafts[draftId];
            const draftData = {
                ...existingDraft,
                ...draft,
                id: draftId,
                updatedAt: now,
                createdAt: existingDraft?.createdAt || now,
                status: updateStatus || DRAFT_STATUS.DRAFT,
                isAutoSaved: autoSave,
                wordCount: this._countWords(draft.content || ''),
                charCount: (draft.content || '').length
            };

            drafts[draftId] = draftData;

            await chrome.storage.local.set({
                [OFFLINE_STORAGE_KEYS.DRAFTS]: drafts
            });

            this.currentDraftId = draftId;

            return {
                success: true,
                draft: draftData
            };

        } catch (error) {
            console.error('保存草稿失败:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    async loadDraft(draftId) {
        try {
            const result = await chrome.storage.local.get([OFFLINE_STORAGE_KEYS.DRAFTS]);
            const drafts = result[OFFLINE_STORAGE_KEYS.DRAFTS] || {};

            const draft = drafts[draftId];

            if (!draft) {
                return {
                    success: false,
                    error: '草稿不存在'
                };
            }

            this.currentDraftId = draftId;

            return {
                success: true,
                draft: draft
            };

        } catch (error) {
            console.error('加载草稿失败:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    async loadAllDrafts(options = {}) {
        const {
            status = null,
            limit = 50,
            offset = 0
        } = options;

        try {
            const result = await chrome.storage.local.get([OFFLINE_STORAGE_KEYS.DRAFTS]);
            let drafts = result[OFFLINE_STORAGE_KEYS.DRAFTS] || {};

            let draftList = Object.values(drafts);

            if (status) {
                draftList = draftList.filter(d => d.status === status);
            }

            draftList.sort((a, b) => {
                return new Date(b.updatedAt) - new Date(a.updatedAt);
            });

            const total = draftList.length;
            const paginatedDrafts = draftList.slice(offset, offset + limit);

            return {
                success: true,
                drafts: paginatedDrafts,
                total: total,
                hasMore: offset + limit < total
            };

        } catch (error) {
            console.error('加载草稿列表失败:', error);
            return {
                success: false,
                error: error.message,
                drafts: [],
                total: 0,
                hasMore: false
            };
        }
    }

    async deleteDraft(draftId) {
        try {
            const result = await chrome.storage.local.get([OFFLINE_STORAGE_KEYS.DRAFTS]);
            const drafts = result[OFFLINE_STORAGE_KEYS.DRAFTS] || {};

            if (!drafts[draftId]) {
                return {
                    success: false,
                    error: '草稿不存在'
                };
            }

            delete drafts[draftId];

            await chrome.storage.local.set({
                [OFFLINE_STORAGE_KEYS.DRAFTS]: drafts
            });

            if (this.currentDraftId === draftId) {
                this.currentDraftId = null;
            }

            return {
                success: true
            };

        } catch (error) {
            console.error('删除草稿失败:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    async duplicateDraft(draftId) {
        try {
            const loadResult = await this.loadDraft(draftId);

            if (!loadResult.success) {
                return loadResult;
            }

            const originalDraft = loadResult.draft;
            const newDraft = {
                ...originalDraft,
                id: this._generateDraftId(),
                title: originalDraft.title + ' (副本)',
                status: DRAFT_STATUS.DRAFT,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
            };

            delete newDraft.publishedAt;
            delete newDraft.publishUrls;

            return await this.saveDraft(newDraft);

        } catch (error) {
            console.error('复制草稿失败:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    startAutoSave(getDraftDataCallback) {
        if (this.autoSaveTimer) {
            this.stopAutoSave();
        }

        this.autoSaveTimer = setInterval(async () => {
            if (typeof getDraftDataCallback === 'function') {
                const draftData = getDraftDataCallback();
                if (draftData && draftData.title) {
                    await this.saveDraft(draftData, { autoSave: true });
                }
            }
        }, this.autoSaveInterval);
    }

    stopAutoSave() {
        if (this.autoSaveTimer) {
            clearInterval(this.autoSaveTimer);
            this.autoSaveTimer = null;
        }
    }

    async addToSyncQueue(draftId, platforms, publishOptions = {}) {
        try {
            const loadResult = await this.loadDraft(draftId);

            if (!loadResult.success) {
                return loadResult;
            }

            const queueItem = {
                id: this._generateQueueId(),
                draftId: draftId,
                draft: loadResult.draft,
                platforms: platforms,
                options: publishOptions,
                status: 'pending',
                createdAt: new Date().toISOString(),
                attempts: 0
            };

            this.syncQueue.push(queueItem);
            await this.saveSyncQueue();

            return {
                success: true,
                queueItem: queueItem
            };

        } catch (error) {
            console.error('添加到同步队列失败:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    async processSyncQueue(syncCallback) {
        if (!this.isOnline) {
            return {
                success: false,
                error: '当前处于离线状态',
                pendingCount: this.syncQueue.length
            };
        }

        const results = [];
        const queueCopy = [...this.syncQueue];

        for (let i = 0; i < queueCopy.length; i++) {
            const queueItem = queueCopy[i];

            if (queueItem.status === 'completed') {
                continue;
            }

            try {
                queueItem.status = 'processing';
                queueItem.startedAt = new Date().toISOString();

                if (typeof syncCallback === 'function') {
                    const result = await syncCallback(queueItem);
                    queueItem.status = 'completed';
                    queueItem.result = result;
                    results.push({
                        queueItem: queueItem,
                        success: true,
                        result: result
                    });
                } else {
                    throw new Error('未提供同步回调函数');
                }

            } catch (error) {
                queueItem.status = 'failed';
                queueItem.error = error.message;
                queueItem.attempts = (queueItem.attempts || 0) + 1;
                queueItem.failedAt = new Date().toISOString();

                results.push({
                    queueItem: queueItem,
                    success: false,
                    error: error.message
                });
            }
        }

        this.syncQueue = this.syncQueue.filter(item => item.status !== 'completed');
        await this.saveSyncQueue();

        return {
            success: true,
            results: results,
            summary: {
                total: results.length,
                success: results.filter(r => r.success).length,
                failed: results.filter(r => !r.success).length
            }
        };
    }

    async loadSyncQueue() {
        try {
            const result = await chrome.storage.local.get([OFFLINE_STORAGE_KEYS.SYNC_QUEUE]);
            this.syncQueue = result[OFFLINE_STORAGE_KEYS.SYNC_QUEUE] || [];
            return this.syncQueue;
        } catch (error) {
            console.error('加载同步队列失败:', error);
            this.syncQueue = [];
            return [];
        }
    }

    async saveSyncQueue() {
        try {
            await chrome.storage.local.set({
                [OFFLINE_STORAGE_KEYS.SYNC_QUEUE]: this.syncQueue
            });
            return true;
        } catch (error) {
            console.error('保存同步队列失败:', error);
            return false;
        }
    }

    async clearSyncQueue(clearAll = false) {
        try {
            if (clearAll) {
                this.syncQueue = [];
            } else {
                this.syncQueue = this.syncQueue.filter(item => item.status !== 'completed');
            }
            await this.saveSyncQueue();
            return { success: true };
        } catch (error) {
            return {
                success: false,
                error: error.message
            };
        }
    }

    async exportDrafts(draftIds = null) {
        try {
            let draftsToExport = [];

            if (draftIds && draftIds.length > 0) {
                for (const id of draftIds) {
                    const result = await this.loadDraft(id);
                    if (result.success) {
                        draftsToExport.push(result.draft);
                    }
                }
            } else {
                const result = await this.loadAllDrafts({ limit: 1000 });
                if (result.success) {
                    draftsToExport = result.drafts;
                }
            }

            const exportData = {
                version: '1.0',
                exportedAt: new Date().toISOString(),
                count: draftsToExport.length,
                drafts: draftsToExport
            };

            return {
                success: true,
                data: exportData,
                jsonString: JSON.stringify(exportData, null, 2)
            };

        } catch (error) {
            return {
                success: false,
                error: error.message
            };
        }
    }

    async importDrafts(jsonData) {
        try {
            let importData;

            if (typeof jsonData === 'string') {
                importData = JSON.parse(jsonData);
            } else {
                importData = jsonData;
            }

            if (!importData.drafts || !Array.isArray(importData.drafts)) {
                return {
                    success: false,
                    error: '导入数据格式错误'
                };
            }

            let importedCount = 0;
            let errors = [];

            for (const draft of importData.drafts) {
                try {
                    draft.id = this._generateDraftId();
                    draft.createdAt = new Date().toISOString();
                    draft.updatedAt = new Date().toISOString();
                    draft.status = DRAFT_STATUS.DRAFT;
                    draft.imported = true;
                    draft.importedFrom = importData.exportedAt || 'unknown';

                    const result = await this.saveDraft(draft);
                    if (result.success) {
                        importedCount++;
                    } else {
                        errors.push({
                            draft: draft,
                            error: result.error
                        });
                    }
                } catch (error) {
                    errors.push({
                        draft: draft,
                        error: error.message
                    });
                }
            }

            return {
                success: true,
                importedCount: importedCount,
                totalCount: importData.drafts.length,
                errors: errors
            };

        } catch (error) {
            return {
                success: false,
                error: error.message
            };
        }
    }

    onNetworkStatusChange(isOnline) {
        console.log(`网络状态变化: ${isOnline ? '在线' : '离线'}`);
        
        if (isOnline && this.syncQueue.length > 0) {
            console.log(`检测到网络恢复，队列中有 ${this.syncQueue.length} 个待同步项`);
        }
    }

    isOnlineStatus() {
        return this.isOnline;
    }

    getCurrentDraftId() {
        return this.currentDraftId;
    }

    getSyncQueue() {
        return [...this.syncQueue];
    }

    getDraftStatus() {
        return DRAFT_STATUS;
    }

    _generateDraftId() {
        return `draft_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    _generateQueueId() {
        return `queue_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    _countWords(text) {
        if (!text) return 0;
        
        const chineseChars = text.match(/[\u4e00-\u9fa5]/g) || [];
        const englishWords = text.match(/[a-zA-Z]+/g) || [];
        const numbers = text.match(/\d+/g) || [];
        
        return chineseChars.length + englishWords.length + numbers.length;
    }

    async getStatistics() {
        try {
            const draftsResult = await this.loadAllDrafts({ limit: 1000 });
            const drafts = draftsResult.drafts || [];

            const stats = {
                totalDrafts: drafts.length,
                byStatus: {},
                totalWords: 0,
                totalChars: 0,
                lastUpdated: null,
                syncQueueSize: this.syncQueue.length,
                isOnline: this.isOnline
            };

            for (const draft of drafts) {
                stats.byStatus[draft.status] = (stats.byStatus[draft.status] || 0) + 1;
                stats.totalWords += draft.wordCount || 0;
                stats.totalChars += draft.charCount || 0;

                if (!stats.lastUpdated || new Date(draft.updatedAt) > new Date(stats.lastUpdated)) {
                    stats.lastUpdated = draft.updatedAt;
                }
            }

            return {
                success: true,
                statistics: stats
            };

        } catch (error) {
            return {
                success: false,
                error: error.message
            };
        }
    }
}

export default new OfflineEditor();
