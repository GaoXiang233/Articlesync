const ERROR_TYPES = {
    NETWORK_ERROR: 'NETWORK_ERROR',
    AUTH_ERROR: 'AUTH_ERROR',
    VALIDATION_ERROR: 'VALIDATION_ERROR',
    RUNTIME_ERROR: 'RUNTIME_ERROR',
    STORAGE_ERROR: 'STORAGE_ERROR',
    SCRIPT_INJECTION_ERROR: 'SCRIPT_INJECTION_ERROR'
};

const LOG_LEVELS = {
    DEBUG: 0,
    INFO: 1,
    WARN: 2,
    ERROR: 3
};

let currentLogLevel = LOG_LEVELS.INFO;

function log(message, level = LOG_LEVELS.INFO, data = null) {
    if (level < currentLogLevel) return;
    
    const timestamp = new Date().toISOString();
    const levelLabels = ['DEBUG', 'INFO', 'WARN', 'ERROR'];
    const logEntry = {
        timestamp,
        level: levelLabels[level],
        message,
        data
    };
    
    switch (level) {
        case LOG_LEVELS.DEBUG:
            console.debug(`[${timestamp}] [DEBUG] ${message}`, data);
            break;
        case LOG_LEVELS.INFO:
            console.info(`[${timestamp}] [INFO] ${message}`, data);
            break;
        case LOG_LEVELS.WARN:
            console.warn(`[${timestamp}] [WARN] ${message}`, data);
            break;
        case LOG_LEVELS.ERROR:
            console.error(`[${timestamp}] [ERROR] ${message}`, data);
            break;
    }
    
    saveLogToStorage(logEntry);
}

async function saveLogToStorage(logEntry) {
    try {
        const result = await chrome.storage.local.get(['backgroundLogs']);
        const logs = result.backgroundLogs || [];
        
        logs.unshift(logEntry);
        
        if (logs.length > 200) {
            logs.splice(200);
        }
        
        await chrome.storage.local.set({ backgroundLogs: logs });
    } catch (error) {
        console.error('保存日志到存储失败:', error);
    }
}

function buildError(errorType, message, details = {}) {
    return {
        type: errorType,
        message: message,
        details: details,
        timestamp: new Date().toISOString()
    };
}

function handleError(error, context = '') {
    let errorType = ERROR_TYPES.RUNTIME_ERROR;
    let userMessage = '操作失败，请稍后重试';
    
    if (error.message) {
        if (error.message.includes('Failed to fetch') || 
            error.message.includes('NetworkError') ||
            error.message.includes('net::')) {
            errorType = ERROR_TYPES.NETWORK_ERROR;
            userMessage = '网络连接失败，请检查网络连接';
        } else if (error.message.includes('401') || 
                   error.message.includes('403') ||
                   error.message.includes('未登录') ||
                   error.message.includes('Unauthorized')) {
            errorType = ERROR_TYPES.AUTH_ERROR;
            userMessage = '请先登录目标平台账号';
        } else if (error.message.includes('validation') ||
                   error.message.includes('不能为空') ||
                   error.message.includes('超过')) {
            errorType = ERROR_TYPES.VALIDATION_ERROR;
            userMessage = error.message;
        }
    }
    
    log(`Error in ${context}: ${error.message}`, LOG_LEVELS.ERROR, {
        errorType,
        error: error.stack || error.message
    });
    
    return buildError(errorType, userMessage, {
        originalError: error.message,
        context: context
    });
}

function setupGlobalErrorHandlers() {
    self.addEventListener('error', (event) => {
        log('Global error caught', LOG_LEVELS.ERROR, {
            message: event.message,
            filename: event.filename,
            lineno: event.lineno,
            colno: event.colno
        });
    });
    
    self.addEventListener('unhandledrejection', (event) => {
        log('Unhandled promise rejection', LOG_LEVELS.ERROR, {
            reason: event.reason
        });
    });
}

chrome.runtime.onInstalled.addListener(async (details) => {
    log(`Extension installed/updated: ${details.reason}`, LOG_LEVELS.INFO);
    
    try {
        await chrome.contextMenus.create({
            id: "sync-article",
            title: "同步文章",
            contexts: ["page", "selection"]
        });
        log('Context menu created successfully', LOG_LEVELS.INFO);
    } catch (error) {
        log('Failed to create context menu', LOG_LEVELS.ERROR, { error: error.message });
    }
    
    try {
        await setupNetworkRules();
        log('Network rules setup completed', LOG_LEVELS.INFO);
    } catch (error) {
        log('Failed to setup network rules', LOG_LEVELS.ERROR, { error: error.message });
    }
    
    if (details.reason === 'install') {
        try {
            await chrome.storage.local.set({
                installDate: new Date().toISOString(),
                operationLogs: [],
                syncStatus: [],
                drafts: {},
                platformSettings: {}
            });
            log('Initial storage setup completed', LOG_LEVELS.INFO);
        } catch (error) {
            log('Failed to setup initial storage', LOG_LEVELS.ERROR, { error: error.message });
        }
    }
});

async function setupNetworkRules() {
    try {
        const rules = [
            {
                "id": 1,
                "priority": 1,
                "action": {
                    "type": "modifyHeaders",
                    "requestHeaders": [
                        { "header": "Origin", "operation": "set", "value": "https://card.weibo.com" },
                        { "header": "Referer", "operation": "set", "value": "https://card.weibo.com/article/v3/editor" }
                    ]
                },
                "condition": {
                    "urlFilter": "https://card.weibo.com/article/v3/*",
                    "resourceTypes": ["xmlhttprequest"]
                }
            },
            {
                "id": 2,
                "priority": 1,
                "action": {
                    "type": "modifyHeaders",
                    "requestHeaders": [
                        { "header": "Origin", "operation": "set", "value": "https://member.bilibili.com" }
                    ]
                },
                "condition": {
                    "urlFilter": "https://api.bilibili.com/x/article/creative/*",
                    "resourceTypes": ["xmlhttprequest"]
                }
            }
        ];
        
        await chrome.declarativeNetRequest.updateDynamicRules({
            addRules: rules,
            removeRuleIds: [1, 2]
        });
        
        log('Network rules updated', LOG_LEVELS.DEBUG);
    } catch (error) {
        throw error;
    }
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
    if (info.menuItemId !== "sync-article") return;
    
    log(`Context menu clicked for tab: ${tab.id}`, LOG_LEVELS.INFO);
    
    try {
        const hasScript = await checkScriptInjected(tab.id);
        
        if (!hasScript) {
            await injectContentScript(tab.id);
        }
        
        await chrome.tabs.sendMessage(tab.id, { action: "startExtraction" });
        log('Article extraction started', LOG_LEVELS.INFO);
        
    } catch (error) {
        const handledError = handleError(error, 'context menu click');
        
        try {
            await chrome.tabs.sendMessage(tab.id, {
                action: "showError",
                error: handledError
            });
        } catch (sendError) {
            log('Failed to send error message to tab', LOG_LEVELS.ERROR, { error: sendError.message });
        }
    }
});

async function checkScriptInjected(tabId) {
    try {
        const response = await chrome.tabs.sendMessage(tabId, { action: "checkScript" });
        return response && response.scriptInjected;
    } catch (error) {
        log('Script check failed, assuming not injected', LOG_LEVELS.DEBUG);
        return false;
    }
}

async function injectContentScript(tabId) {
    try {
        await chrome.scripting.executeScript({
            target: { tabId: tabId },
            files: ['contentScript.js']
        });
        log('Content script injected successfully', LOG_LEVELS.INFO, { tabId });
    } catch (error) {
        log('Content script injection failed', LOG_LEVELS.ERROR, { tabId, error: error.message });
        throw buildError(ERROR_TYPES.SCRIPT_INJECTION_ERROR, '无法注入脚本到当前页面', {
            originalError: error.message
        });
    }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    log(`Received message: ${message.action}`, LOG_LEVELS.DEBUG);
    
    const handleMessage = async () => {
        try {
            switch (message.action) {
                case "articleExtracted":
                    await handleArticleExtracted(message.data, sender.tab);
                    sendResponse({ success: true });
                    break;
                    
                case "getSyncStatus":
                    const status = await getSyncStatus();
                    sendResponse({ success: true, data: status });
                    break;
                    
                case "saveDraft":
                    const draftResult = await saveDraftStorage(message.draft);
                    sendResponse({ success: true, data: draftResult });
                    break;
                    
                case "loadDraft":
                    const loadedDraft = await loadDraftStorage(message.draftId);
                    sendResponse({ success: true, data: loadedDraft });
                    break;
                    
                case "getLogs":
                    const logs = await getLogs(message.limit || 50);
                    sendResponse({ success: true, data: logs });
                    break;
                    
                case "clearLogs":
                    await clearLogs();
                    sendResponse({ success: true });
                    break;
                    
                case "checkHealth":
                    const healthStatus = await checkHealth();
                    sendResponse({ success: true, data: healthStatus });
                    break;
                    
                default:
                    log(`Unknown action: ${message.action}`, LOG_LEVELS.WARN);
                    sendResponse({ success: false, error: 'Unknown action' });
            }
        } catch (error) {
            const handledError = handleError(error, `message handler: ${message.action}`);
            sendResponse({ success: false, error: handledError });
        }
    };
    
    handleMessage();
    return true;
});

async function handleArticleExtracted(articleData, tab) {
    log('Article extracted, processing...', LOG_LEVELS.INFO);
    
    if (!articleData || !articleData.content) {
        throw buildError(ERROR_TYPES.VALIDATION_ERROR, '无法提取文章内容', {
            url: tab?.url
        });
    }
    
    try {
        await chrome.storage.local.set({ 
            article: {
                title: articleData.title,
                content: articleData.content,
                extractedAt: new Date().toISOString(),
                sourceUrl: tab?.url
            }
        });
        log('Article saved to storage', LOG_LEVELS.INFO);
    } catch (error) {
        throw buildError(ERROR_TYPES.STORAGE_ERROR, '保存文章数据失败', {
            originalError: error.message
        });
    }
    
    try {
        const currentWindow = await chrome.windows.getCurrent();
        const width = Math.round(currentWindow.width * 0.85);
        const height = Math.round(currentWindow.height * 0.8);
        const left = Math.round((currentWindow.width - width) / 2 + currentWindow.left);
        const top = Math.round((currentWindow.height - height) / 2 + currentWindow.top);
        
        const syncWindow = await chrome.windows.create({
            url: `sync/sync.html?currentUrl=${encodeURIComponent(tab.url || '')}`,
            type: "popup",
            width: width,
            height: height,
            left: left,
            top: top
        });
        
        log(`Sync window created: ${syncWindow.id}`, LOG_LEVELS.INFO);
        
    } catch (error) {
        throw buildError(ERROR_TYPES.RUNTIME_ERROR, '无法打开同步窗口', {
            originalError: error.message
        });
    }
}

async function getSyncStatus() {
    try {
        const result = await chrome.storage.local.get(['syncStatus']);
        return result.syncStatus || [];
    } catch (error) {
        throw buildError(ERROR_TYPES.STORAGE_ERROR, '获取同步状态失败', {
            originalError: error.message
        });
    }
}

async function saveDraftStorage(draft) {
    try {
        const result = await chrome.storage.local.get(['drafts']);
        const drafts = result.drafts || {};
        
        const draftId = draft.id || `draft_${Date.now()}`;
        const draftData = {
            ...draft,
            id: draftId,
            updatedAt: new Date().toISOString()
        };
        
        if (!draftData.createdAt) {
            draftData.createdAt = draftData.updatedAt;
        }
        
        drafts[draftId] = draftData;
        
        await chrome.storage.local.set({ drafts });
        log(`Draft saved: ${draftId}`, LOG_LEVELS.INFO);
        
        return draftData;
    } catch (error) {
        throw buildError(ERROR_TYPES.STORAGE_ERROR, '保存草稿失败', {
            originalError: error.message
        });
    }
}

async function loadDraftStorage(draftId) {
    try {
        const result = await chrome.storage.local.get(['drafts']);
        const drafts = result.drafts || {};
        
        return drafts[draftId] || null;
    } catch (error) {
        throw buildError(ERROR_TYPES.STORAGE_ERROR, '加载草稿失败', {
            originalError: error.message
        });
    }
}

async function getLogs(limit = 50) {
    try {
        const result = await chrome.storage.local.get(['backgroundLogs', 'operationLogs']);
        const backgroundLogs = result.backgroundLogs || [];
        const operationLogs = result.operationLogs || [];
        
        const allLogs = [
            ...backgroundLogs.map(l => ({ ...l, source: 'background' })),
            ...operationLogs.map(l => ({ ...l, source: 'operation' }))
        ].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
        
        return allLogs.slice(0, limit);
    } catch (error) {
        log('Failed to get logs', LOG_LEVELS.ERROR, { error: error.message });
        return [];
    }
}

async function clearLogs() {
    try {
        await chrome.storage.local.set({ 
            backgroundLogs: [],
            operationLogs: []
        });
        log('Logs cleared', LOG_LEVELS.INFO);
    } catch (error) {
        throw buildError(ERROR_TYPES.STORAGE_ERROR, '清除日志失败', {
            originalError: error.message
        });
    }
}

async function checkHealth() {
    const healthStatus = {
        timestamp: new Date().toISOString(),
        status: 'healthy',
        checks: {}
    };
    
    try {
        await chrome.storage.local.set({ healthCheck: true });
        const result = await chrome.storage.local.get(['healthCheck']);
        healthStatus.checks.storage = result.healthCheck === true ? 'ok' : 'failed';
    } catch (error) {
        healthStatus.checks.storage = 'failed';
        healthStatus.status = 'degraded';
    }
    
    try {
        const permissions = await chrome.permissions.getAll();
        healthStatus.checks.permissions = 'ok';
        healthStatus.permissions = permissions;
    } catch (error) {
        healthStatus.checks.permissions = 'failed';
    }
    
    try {
        const result = await chrome.storage.local.get(['backgroundLogs', 'operationLogs', 'syncStatus', 'drafts']);
        healthStatus.dataCounts = {
            backgroundLogs: (result.backgroundLogs || []).length,
            operationLogs: (result.operationLogs || []).length,
            syncStatus: (result.syncStatus || []).length,
            drafts: Object.keys(result.drafts || {}).length
        };
    } catch (error) {
        log('Failed to get data counts for health check', LOG_LEVELS.WARN);
    }
    
    return healthStatus;
}

setupGlobalErrorHandlers();

log('Background script initialized', LOG_LEVELS.INFO);
