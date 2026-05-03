let currentToastTimer = null;
let settingsData = {};

document.addEventListener('DOMContentLoaded', function () {
    initializeSettings();
    loadPlatformOptions();
    loadSettings();
    setupEventListeners();
});

function initializeSettings() {
    settingsData = {};
}

function setupEventListeners() {
    const saveButton = document.getElementById('save-settings');
    if (saveButton) {
        saveButton.addEventListener('click', saveSettings);
    }

    const tabButtons = document.querySelectorAll('.tab-button');
    const tabContents = document.querySelectorAll('.tab-content');

    tabButtons.forEach(button => {
        button.addEventListener('click', function () {
            tabButtons.forEach(btn => btn.classList.remove('active'));
            this.classList.add('active');
            
            const tab = this.getAttribute('data-tab');
            tabContents.forEach(content => {
                content.classList.remove('active');
                if (content.id === tab) {
                    content.classList.add('active');
                }
            });
        });
    });

    const platformSelect = document.getElementById('platform-select');
    if (platformSelect) {
        platformSelect.addEventListener('change', handlePlatformChange);
    }
}

function showToast(message, type = 'info') {
    const toast = document.getElementById('toast');
    
    if (!toast) return;

    if (currentToastTimer) {
        clearTimeout(currentToastTimer);
        currentToastTimer = null;
    }

    toast.className = `toast ${type}`;
    toast.textContent = message;

    setTimeout(() => {
        toast.classList.add('show');
    }, 10);

    currentToastTimer = setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => {
            toast.className = 'toast';
        }, 300);
    }, 3000);
}

function loadPlatformOptions() {
    const platformSelect = document.getElementById('platform-select');
    
    if (!platformSelect) return;

    platformSelect.innerHTML = '<option value="">请选择平台</option>';

    chrome.storage.local.get(['accounts'], (result) => {
        const accounts = result.accounts || [];
        const discuzAccounts = accounts.filter(account => account.platform === 'discuz');
        
        if (discuzAccounts.length > 0) {
            discuzAccounts.forEach(account => {
                const option = document.createElement('option');
                option.value = account.url;
                option.textContent = account.platformName;
                platformSelect.appendChild(option);
            });
        } else {
            const option = document.createElement('option');
            option.value = '';
            option.textContent = '暂无可用平台';
            option.disabled = true;
            platformSelect.appendChild(option);
        }
    });
}

function handlePlatformChange() {
    const platformSelect = document.getElementById('platform-select');
    const selectedValue = platformSelect.value;
    
    if (settingsData.data && settingsData.data[selectedValue]) {
        const platformConfig = settingsData.data[selectedValue];
        document.getElementById('forum-id').value = platformConfig.discuzForumId || '';
        document.getElementById('category-id').value = platformConfig.discuzCategoryId || '';
    } else {
        document.getElementById('forum-id').value = '';
        document.getElementById('category-id').value = '';
    }
}

function loadSettings() {
    chrome.storage.local.get([
        'selectedPlatform',
        'syncType',
        'promoteToggle',
        'data'
    ], function (result) {
        settingsData = {
            selectedPlatform: result.selectedPlatform || '',
            syncType: result.syncType || '1',
            promoteToggle: result.promoteToggle !== false,
            data: result.data || {}
        };

        const platformSelect = document.getElementById('platform-select');
        if (platformSelect) {
            platformSelect.value = settingsData.selectedPlatform;
            handlePlatformChange();
        }

        const syncTypeSelect = document.getElementById('sync-type');
        if (syncTypeSelect) {
            syncTypeSelect.value = settingsData.syncType;
        }

        const promoteToggle = document.getElementById('promote-toggle');
        if (promoteToggle) {
            promoteToggle.checked = settingsData.promoteToggle;
        }
    });
}

function validateSettings() {
    const forumId = document.getElementById('forum-id').value.trim();
    const categoryId = document.getElementById('category-id').value.trim();

    if (forumId && !/^\d+$/.test(forumId)) {
        showToast('板块 ID 必须是数字', 'warning');
        document.getElementById('forum-id').focus();
        return false;
    }

    if (categoryId && !/^\d+$/.test(categoryId)) {
        showToast('分类 ID 必须是数字', 'warning');
        document.getElementById('category-id').focus();
        return false;
    }

    return true;
}

function saveSettings() {
    const saveButton = document.getElementById('save-settings');

    if (!validateSettings()) {
        return;
    }

    const selectedPlatform = document.getElementById('platform-select').value;
    const forumId = document.getElementById('forum-id').value.trim();
    const categoryId = document.getElementById('category-id').value.trim();
    const syncType = document.getElementById('sync-type').value;
    const promoteToggle = document.getElementById('promote-toggle').checked;

    if (saveButton) {
        saveButton.disabled = true;
        saveButton.classList.add('saving');
        saveButton.innerHTML = '<span class="loading-spinner"></span> 保存中...';
    }

    const dataToSave = {
        syncType: syncType,
        promoteToggle: promoteToggle,
        selectedPlatform: selectedPlatform,
        data: settingsData.data || {}
    };

    if (selectedPlatform) {
        dataToSave.data[selectedPlatform] = {
            discuzForumId: forumId,
            discuzCategoryId: categoryId,
            updatedAt: new Date().toISOString()
        };
    }

    chrome.storage.local.set(dataToSave, function () {
        settingsData = dataToSave;

        if (saveButton) {
            saveButton.innerHTML = '<span>✓</span> 已保存';
            
            setTimeout(() => {
                saveButton.disabled = false;
                saveButton.classList.remove('saving');
                saveButton.textContent = '保存设置';
            }, 2000);
        }

        showToast('设置保存成功！', 'success');
        
        logOperation('save_settings', {
            selectedPlatform,
            syncType,
            promoteToggle
        });
    });
}

function logOperation(action, details) {
    chrome.storage.local.get(['operationLogs'], (result) => {
        const logs = result.operationLogs || [];
        
        logs.unshift({
            timestamp: new Date().toISOString(),
            action: action,
            details: details
        });

        if (logs.length > 100) {
            logs.splice(100);
        }

        chrome.storage.local.set({ operationLogs: logs });
    });
}

export {
    showToast,
    loadSettings,
    saveSettings
};
