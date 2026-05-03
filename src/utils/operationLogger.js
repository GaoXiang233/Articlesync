const LOG_STORAGE_KEY = 'operationLogs';
const MAX_LOGS_COUNT = 500;

const LOG_LEVELS = {
    DEBUG: 'debug',
    INFO: 'info',
    WARN: 'warn',
    ERROR: 'error'
};

const LOG_TYPES = {
    USER_ACTION: 'user_action',
    SYSTEM_EVENT: 'system_event',
    SYNC_OPERATION: 'sync_operation',
    DRAFT_OPERATION: 'draft_operation',
    SETTINGS_CHANGE: 'settings_change',
    ACCOUNT_OPERATION: 'account_operation',
    AI_OPTIMIZATION: 'ai_optimization',
    NETWORK_STATUS: 'network_status'
};

class OperationLogger {
    constructor() {
        this.logs = [];
        this.maxCount = MAX_LOGS_COUNT;
        this.enabled = true;
    }

    async log(level, type, action, details = {}, metadata = {}) {
        if (!this.enabled) {
            return { success: false, error: '日志记录已禁用' };
        }

        try {
            const logEntry = {
                id: this._generateLogId(),
                timestamp: new Date().toISOString(),
                level: level,
                type: type,
                action: action,
                details: details,
                metadata: {
                    ...metadata,
                    userAgent: navigator.userAgent,
                    online: navigator.onLine
                }
            };

            await this._saveLog(logEntry);

            return {
                success: true,
                log: logEntry
            };

        } catch (error) {
            console.error('记录日志失败:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    async debug(type, action, details = {}, metadata = {}) {
        return await this.log(LOG_LEVELS.DEBUG, type, action, details, metadata);
    }

    async info(type, action, details = {}, metadata = {}) {
        return await this.log(LOG_LEVELS.INFO, type, action, details, metadata);
    }

    async warn(type, action, details = {}, metadata = {}) {
        return await this.log(LOG_LEVELS.WARN, type, action, details, metadata);
    }

    async error(type, action, details = {}, metadata = {}) {
        return await this.log(LOG_LEVELS.ERROR, type, action, details, metadata);
    }

    async logUserAction(action, details = {}) {
        return await this.info(LOG_TYPES.USER_ACTION, action, details);
    }

    async logSystemEvent(action, details = {}) {
        return await this.info(LOG_TYPES.SYSTEM_EVENT, action, details);
    }

    async logSyncOperation(action, details = {}) {
        return await this.info(LOG_TYPES.SYNC_OPERATION, action, details);
    }

    async logSyncSuccess(platform, articleTitle) {
        return await this.logSyncOperation('publish_success', {
            platform: platform,
            articleTitle: articleTitle,
            result: 'success'
        });
    }

    async logSyncFailed(platform, articleTitle, errorMessage) {
        return await this.error(LOG_TYPES.SYNC_OPERATION, 'publish_failed', {
            platform: platform,
            articleTitle: articleTitle,
            error: errorMessage,
            result: 'failed'
        });
    }

    async logDraftOperation(action, details = {}) {
        return await this.info(LOG_TYPES.DRAFT_OPERATION, action, details);
    }

    async logSettingsChange(settingKey, oldValue, newValue) {
        return await this.info(LOG_TYPES.SETTINGS_CHANGE, 'setting_updated', {
            key: settingKey,
            oldValue: this._maskSensitiveData(oldValue),
            newValue: this._maskSensitiveData(newValue)
        });
    }

    async logAccountOperation(action, platform, details = {}) {
        return await this.info(LOG_TYPES.ACCOUNT_OPERATION, action, {
            platform: platform,
            ...details
        });
    }

    async logAIOperation(action, details = {}) {
        return await this.info(LOG_TYPES.AI_OPTIMIZATION, action, {
            ...details,
            timestamp: new Date().toISOString()
        });
    }

    async logNetworkStatus(isOnline) {
        return await this.info(LOG_TYPES.NETWORK_STATUS, isOnline ? 'online' : 'offline', {
            isOnline: isOnline
        });
    }

    async _saveLog(logEntry) {
        try {
            const result = await chrome.storage.local.get([LOG_STORAGE_KEY]);
            let logs = result[LOG_STORAGE_KEY] || [];

            logs.unshift(logEntry);

            if (logs.length > this.maxCount) {
                logs = logs.slice(0, this.maxCount);
            }

            await chrome.storage.local.set({
                [LOG_STORAGE_KEY]: logs
            });

        } catch (error) {
            throw error;
        }
    }

    async getLogs(options = {}) {
        const {
            level = null,
            type = null,
            action = null,
            limit = 50,
            offset = 0,
            startDate = null,
            endDate = null
        } = options;

        try {
            const result = await chrome.storage.local.get([LOG_STORAGE_KEY]);
            let logs = result[LOG_STORAGE_KEY] || [];

            if (level) {
                logs = logs.filter(l => l.level === level);
            }

            if (type) {
                logs = logs.filter(l => l.type === type);
            }

            if (action) {
                logs = logs.filter(l => l.action === action);
            }

            if (startDate) {
                const start = new Date(startDate);
                logs = logs.filter(l => new Date(l.timestamp) >= start);
            }

            if (endDate) {
                const end = new Date(endDate);
                logs = logs.filter(l => new Date(l.timestamp) <= end);
            }

            const total = logs.length;
            const paginatedLogs = logs.slice(offset, offset + limit);

            return {
                success: true,
                logs: paginatedLogs,
                total: total,
                hasMore: offset + limit < total
            };

        } catch (error) {
            console.error('获取日志失败:', error);
            return {
                success: false,
                error: error.message,
                logs: [],
                total: 0,
                hasMore: false
            };
        }
    }

    async getStatistics(options = {}) {
        const {
            startDate = null,
            endDate = null
        } = options;

        try {
            const result = await chrome.storage.local.get([LOG_STORAGE_KEY]);
            let logs = result[LOG_STORAGE_KEY] || [];

            if (startDate) {
                const start = new Date(startDate);
                logs = logs.filter(l => new Date(l.timestamp) >= start);
            }

            if (endDate) {
                const end = new Date(endDate);
                logs = logs.filter(l => new Date(l.timestamp) <= end);
            }

            const stats = {
                totalLogs: logs.length,
                byLevel: {},
                byType: {},
                byAction: {},
                errorCount: 0,
                warningCount: 0,
                successOperations: 0,
                failedOperations: 0,
                timeRange: {
                    start: logs.length > 0 ? logs[logs.length - 1].timestamp : null,
                    end: logs.length > 0 ? logs[0].timestamp : null
                }
            };

            for (const log of logs) {
                stats.byLevel[log.level] = (stats.byLevel[log.level] || 0) + 1;
                stats.byType[log.type] = (stats.byType[log.type] || 0) + 1;
                stats.byAction[log.action] = (stats.byAction[log.action] || 0) + 1;

                if (log.level === LOG_LEVELS.ERROR) {
                    stats.errorCount++;
                }
                if (log.level === LOG_LEVELS.WARN) {
                    stats.warningCount++;
                }

                if (log.action === 'publish_success' || log.details?.result === 'success') {
                    stats.successOperations++;
                }
                if (log.action === 'publish_failed' || log.details?.result === 'failed') {
                    stats.failedOperations++;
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

    async clearLogs(options = {}) {
        const {
            olderThan = null,
            type = null,
            level = null
        } = options;

        try {
            const result = await chrome.storage.local.get([LOG_STORAGE_KEY]);
            let logs = result[LOG_STORAGE_KEY] || [];

            let originalCount = logs.length;

            if (olderThan) {
                const cutoffDate = new Date(olderThan);
                logs = logs.filter(l => new Date(l.timestamp) >= cutoffDate);
            }

            if (type) {
                logs = logs.filter(l => l.type !== type);
            }

            if (level) {
                logs = logs.filter(l => l.level !== level);
            }

            if (!olderThan && !type && !level) {
                logs = [];
            }

            await chrome.storage.local.set({
                [LOG_STORAGE_KEY]: logs
            });

            return {
                success: true,
                clearedCount: originalCount - logs.length,
                remainingCount: logs.length
            };

        } catch (error) {
            return {
                success: false,
                error: error.message
            };
        }
    }

    async exportLogs(options = {}) {
        const {
            format = 'json',
            startDate = null,
            endDate = null,
            level = null,
            type = null
        } = options;

        try {
            const getResult = await this.getLogs({
                level,
                type,
                startDate,
                endDate,
                limit: 10000,
                offset: 0
            });

            if (!getResult.success) {
                return getResult;
            }

            const logs = getResult.logs;

            let exportData;
            let mimeType;

            if (format === 'csv') {
                exportData = this._convertToCSV(logs);
                mimeType = 'text/csv';
            } else {
                exportData = JSON.stringify({
                    version: '1.0',
                    exportedAt: new Date().toISOString(),
                    count: logs.length,
                    logs: logs
                }, null, 2);
                mimeType = 'application/json';
            }

            return {
                success: true,
                data: exportData,
                mimeType: mimeType,
                count: logs.length
            };

        } catch (error) {
            return {
                success: false,
                error: error.message
            };
        }
    }

    _convertToCSV(logs) {
        if (!logs || logs.length === 0) {
            return '';
        }

        const headers = ['ID', '时间', '级别', '类型', '操作', '详情', '元数据'];
        const rows = [headers.join(',')];

        for (const log of logs) {
            const row = [
                log.id,
                log.timestamp,
                log.level,
                log.type,
                log.action,
                this._escapeCSV(JSON.stringify(log.details || {})),
                this._escapeCSV(JSON.stringify(log.metadata || {}))
            ];
            rows.push(row.join(','));
        }

        return rows.join('\n');
    }

    _escapeCSV(value) {
        if (value.includes(',') || value.includes('"') || value.includes('\n')) {
            return `"${value.replace(/"/g, '""')}"`;
        }
        return value;
    }

    _maskSensitiveData(value) {
        if (typeof value === 'string') {
            if (value.length > 8) {
                return value.substring(0, 4) + '****' + value.substring(value.length - 4);
            }
            return '****';
        }
        if (typeof value === 'object' && value !== null) {
            const masked = {};
            for (const key in value) {
                if (key.toLowerCase().includes('token') || 
                    key.toLowerCase().includes('secret') ||
                    key.toLowerCase().includes('password') ||
                    key.toLowerCase().includes('apikey')) {
                    masked[key] = '****';
                } else {
                    masked[key] = this._maskSensitiveData(value[key]);
                }
            }
            return masked;
        }
        return value;
    }

    setEnabled(enabled) {
        this.enabled = enabled;
    }

    isEnabled() {
        return this.enabled;
    }

    setMaxCount(count) {
        this.maxCount = Math.max(100, Math.min(count, 10000));
    }

    getLogLevels() {
        return LOG_LEVELS;
    }

    getLogTypes() {
        return LOG_TYPES;
    }

    _generateLogId() {
        return `log_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }
}

export default new OperationLogger();
