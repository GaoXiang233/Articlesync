import adapters from '../adapters/adapters';

let currentToastTimer = null;

document.addEventListener('DOMContentLoaded', function () {
    initializeUI();
    loadAccounts();
    loadSyncStatus();
    setupEventListeners();
});

function initializeUI() {
    console.log('ArticleSync popup initialized');
}

function setupEventListeners() {
    document.getElementById('status-tab').addEventListener('click', () => switchTab('status'));
    document.getElementById('account-tab').addEventListener('click', () => switchTab('account'));
    document.getElementById('about-tab').addEventListener('click', () => switchTab('about'));

    document.getElementById('group-btn').addEventListener('click', () => {
        chrome.tabs.create({ url: 'https://jq.qq.com/?_wv=1027&k=5cvR0GN' });
    });

    document.getElementById('feedback-btn').addEventListener('click', () => {
        chrome.tabs.create({ url: 'https://github.com/iAJue/Articlesync/issues' });
    });

    document.getElementById('clear-btn').addEventListener('click', clearAllRecords);
    document.getElementById('add-account-btn').addEventListener('click', showAddAccountSection);
    document.getElementById('back-to-tabs-btn').addEventListener('click', hideAddAccountSection);

    document.querySelectorAll('.account-option').forEach(option => {
        option.addEventListener('click', handlePlatformSelection);
    });

    document.getElementById('save-account-btn').addEventListener('click', saveAccount);

    const accountNameInput = document.getElementById('account-name');
    const accountUrlInput = document.getElementById('account-url');
    
    if (accountNameInput && accountUrlInput) {
        [accountNameInput, accountUrlInput].forEach(input => {
            input.addEventListener('input', validateAccountForm);
            input.addEventListener('keypress', (e) => {
                if (e.key === 'Enter') {
                    saveAccount();
                }
            });
        });
    }
}

function switchTab(tab) {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.content-section').forEach(section => section.classList.add('hidden'));
    
    const targetTab = document.getElementById(`${tab}-tab`);
    const targetContent = document.getElementById(`${tab}-content`);
    
    if (targetTab) targetTab.classList.add('active');
    if (targetContent) targetContent.classList.remove('hidden');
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

function loadSyncStatus() {
    chrome.storage.local.get(['syncStatus'], (result) => {
        const statusContainer = document.getElementById('task-status');
        
        if (!statusContainer) return;
        
        statusContainer.innerHTML = '';

        const syncStatus = result.syncStatus || [];

        if (syncStatus.length > 0) {
            syncStatus.forEach((task) => {
                const taskItem = document.createElement('div');
                taskItem.classList.add('task-items');
                
                const taskTitle = document.createElement('span');
                taskTitle.classList.add('task-title');
                
                if (task.status === 'success') {
                    taskTitle.textContent = `${task.platform}: ${task.title}`;
                    taskTitle.title = `${task.platform}: ${task.title}`;
                } else {
                    taskTitle.textContent = `${task.platform}: ${task.title} - ${task.message}`;
                    taskTitle.title = `${task.platform}: ${task.title} - ${task.message}`;
                }
                
                const taskStatus = document.createElement('span');
                taskStatus.classList.add('task-status');
                taskStatus.textContent = task.status === 'success' ? '成功' : '失败';
                taskStatus.classList.add(task.status);
                
                taskItem.appendChild(taskTitle);
                taskItem.appendChild(taskStatus);
                statusContainer.appendChild(taskItem);
            });
        } else {
            statusContainer.innerHTML = createEmptyState('暂无同步任务', '同步文章后会在这里显示状态');
        }
    });
}

function createEmptyState(title, description) {
    return `
        <div class="empty-state">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                <path d="M9 12h3.75M15 12h.75m-7.5 0a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm7.5 0a.75.75 0 11-1.5 0 .75.75 0 011.5 0z" />
                <path d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
            </svg>
            <p><strong>${title}</strong></p>
            ${description ? `<p style="font-size: 12px; margin-top: 4px;">${description}</p>` : ''}
        </div>
    `;
}

async function loadAccounts() {
    const accountList = document.getElementById('account-list');
    
    if (!accountList) return;
    
    accountList.innerHTML = '';

    let hasAccounts = false;

    for (const adapter of adapters) {
        try {
            const accountData = await adapter.getMetaData();
            const accountDataArray = Array.isArray(accountData) ? accountData : [accountData];
            
            for (const account of accountDataArray) {
                hasAccounts = true;
                createAccountCard(accountList, account);
            }
        } catch (error) {
            console.log(`适配器 ${adapter.name} 未登录或获取信息失败:`, error.message);
        }
    }

    if (!hasAccounts) {
        accountList.innerHTML = createEmptyState('暂无登录账号', '请先登录相关平台或手动添加自建平台');
    }
}

function createAccountCard(container, account) {
    const accountItem = document.createElement('div');
    accountItem.classList.add('task-item');
    accountItem.title = `${account.displayName}: ${account.title}`;

    if (account.icon) {
        const platformIcon = document.createElement('img');
        platformIcon.src = account.icon;
        platformIcon.alt = account.displayName;
        platformIcon.classList.add('platform-icon');
        accountItem.appendChild(platformIcon);
    }

    const platformLabel = document.createElement('p');
    platformLabel.classList.add('platform-label');
    platformLabel.textContent = account.displayName;
    accountItem.appendChild(platformLabel);

    if (account.avatar) {
        const avatarIcon = document.createElement('img');
        avatarIcon.src = account.avatar;
        avatarIcon.alt = account.title;
        avatarIcon.classList.add('avatar');
        accountItem.appendChild(avatarIcon);
    }

    const accountName = document.createElement('p');
    accountName.textContent = account.title;
    accountItem.appendChild(accountName);

    const statusBadge = document.createElement('span');
    statusBadge.classList.add('status-badge', 'online');
    statusBadge.innerHTML = '<span class="status-dot"></span>已登录';
    accountItem.appendChild(statusBadge);

    container.appendChild(accountItem);
}

function showAddAccountSection() {
    const navTabs = document.querySelector('.nav-tabs');
    const content = document.querySelector('.content');
    const bottomButtons = document.querySelector('.bottom-buttons');
    const addAccountSection = document.getElementById('add-account-section');

    if (navTabs) navTabs.classList.add('hidden');
    if (content) content.classList.add('hidden');
    if (bottomButtons) bottomButtons.classList.add('hidden');
    if (addAccountSection) addAccountSection.classList.remove('hidden');

    loadSavedAccounts();
}

function hideAddAccountSection() {
    const navTabs = document.querySelector('.nav-tabs');
    const content = document.querySelector('.content');
    const bottomButtons = document.querySelector('.bottom-buttons');
    const addAccountSection = document.getElementById('add-account-section');
    const accountUrlInput = document.getElementById('account-url-input');
    const accountName = document.getElementById('account-name');
    const accountUrl = document.getElementById('account-url');

    if (navTabs) navTabs.classList.remove('hidden');
    if (content) content.classList.remove('hidden');
    if (bottomButtons) bottomButtons.classList.remove('hidden');
    if (addAccountSection) addAccountSection.classList.add('hidden');
    if (accountUrlInput) accountUrlInput.classList.add('hidden');

    if (accountName) accountName.value = '';
    if (accountUrl) accountUrl.value = '';

    document.querySelectorAll('.account-option').forEach(opt => {
        opt.classList.remove('selected');
    });
}

function handlePlatformSelection(event) {
    document.querySelectorAll('.account-option').forEach(item => {
        item.classList.remove('selected');
    });

    const selectedOption = event.currentTarget;
    selectedOption.classList.add('selected');
    
    const platform = selectedOption.getAttribute('data-platform');
    const accountUrlInput = document.getElementById('account-url-input');
    const saveBtn = document.getElementById('save-account-btn');

    if (platform === 'typecho') {
        showToast('暂不支持 Typecho 平台', 'warning');
        return;
    }

    if (accountUrlInput) {
        accountUrlInput.classList.remove('hidden');
    }
    
    if (saveBtn) {
        saveBtn.setAttribute('data-platform', platform);
    }
    
    validateAccountForm();
}

function validateAccountForm() {
    const accountName = document.getElementById('account-name');
    const accountUrl = document.getElementById('account-url');
    const saveBtn = document.getElementById('save-account-btn');

    if (!accountName || !accountUrl || !saveBtn) return;

    const name = accountName.value.trim();
    const url = accountUrl.value.trim();
    const platform = saveBtn.getAttribute('data-platform');

    const isValid = name.length > 0 && isValidUrl(url) && platform;
    
    saveBtn.disabled = !isValid;
}

function isValidUrl(string) {
    try {
        const url = new URL(string);
        return url.protocol === 'http:' || url.protocol === 'https:';
    } catch (_) {
        return false;
    }
}

function saveAccount() {
    const nameInput = document.getElementById('account-name');
    const urlInput = document.getElementById('account-url');
    const saveBtn = document.getElementById('save-account-btn');

    if (!nameInput || !urlInput || !saveBtn) {
        showToast('表单元素缺失', 'error');
        return;
    }

    const name = nameInput.value.trim();
    const url = urlInput.value.trim();
    const platform = saveBtn.getAttribute('data-platform');

    if (!platform) {
        showToast('请先选择平台类型', 'warning');
        return;
    }

    if (!name) {
        showToast('请输入平台名称', 'warning');
        nameInput.focus();
        return;
    }

    if (!isValidUrl(url)) {
        showToast('请输入有效的网址（需要包含 http:// 或 https://）', 'warning');
        urlInput.focus();
        return;
    }

    saveBtn.disabled = true;
    saveBtn.innerHTML = '<span class="loading-spinner"></span> 保存中...';

    chrome.storage.local.get(['accounts'], (result) => {
        const accounts = result.accounts || [];
        const existingAccount = accounts.find(account => 
            account.url.toLowerCase() === url.toLowerCase()
        );

        if (existingAccount) {
            showToast('此网址已经存在，无法重复添加', 'warning');
            resetSaveButton();
            return;
        }

        accounts.push({ 
            platform, 
            platformName: name, 
            url,
            createdAt: new Date().toISOString()
        });

        chrome.storage.local.set({ accounts }, () => {
            showToast('账号保存成功！', 'success');
            
            nameInput.value = '';
            urlInput.value = '';
            
            document.getElementById('account-url-input').classList.add('hidden');
            document.querySelectorAll('.account-option').forEach(opt => {
                opt.classList.remove('selected');
            });
            
            loadSavedAccounts();
            resetSaveButton();
        });
    });
}

function resetSaveButton() {
    const saveBtn = document.getElementById('save-account-btn');
    if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.textContent = '保存账号';
    }
}

function deleteAccount(index) {
    chrome.storage.local.get(['accounts'], (result) => {
        const accounts = result.accounts || [];
        const deletedAccount = accounts[index];
        
        accounts.splice(index, 1);
        
        chrome.storage.local.set({ accounts }, () => {
            showToast(`已删除账号: ${deletedAccount.platformName}`, 'info');
            loadSavedAccounts();
        });
    });
}

function loadSavedAccounts() {
    chrome.storage.local.get(['accounts'], (result) => {
        const accountList = document.getElementById('other-account-list');
        
        if (!accountList) return;
        
        accountList.innerHTML = '';

        const accounts = result.accounts || [];

        if (accounts.length > 0) {
            accounts.forEach((account, index) => {
                const accountItem = document.createElement('div');
                accountItem.classList.add('task-items');
                
                const platformName = document.createElement('span');
                platformName.textContent = `${capitalizeFirst(account.platform)}: ${account.platformName}`;
                platformName.title = `${account.platformName} - ${account.url}`;
                
                const deleteButton = document.createElement('button');
                deleteButton.textContent = '删除';
                deleteButton.classList.add('delete-btn');
                deleteButton.addEventListener('click', () => {
                    if (confirm(`确定要删除账号 "${account.platformName}" 吗？`)) {
                        deleteAccount(index);
                    }
                });
                
                accountItem.appendChild(platformName);
                accountItem.appendChild(deleteButton);
                accountList.appendChild(accountItem);
            });
        } else {
            accountList.innerHTML = `
                <div style="text-align: center; padding: 20px; color: var(--text-secondary); font-size: 13px;">
                    暂无已保存的自建平台
                </div>
            `;
        }
    });
}

function capitalizeFirst(string) {
    return string.charAt(0).toUpperCase() + string.slice(1);
}

function clearAllRecords() {
    if (confirm('确定要清空所有同步记录吗？此操作不可恢复。')) {
        chrome.storage.local.get(['accounts'], (result) => {
            const accounts = result.accounts || [];
            
            chrome.storage.local.clear(() => {
                chrome.storage.local.set({ accounts }, () => {
                    loadSyncStatus();
                    showToast('同步记录已清空', 'success');
                });
            });
        });
    }
}

export {
    showToast,
    loadSyncStatus,
    loadAccounts
};
