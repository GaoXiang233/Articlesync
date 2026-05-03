import syncManager from '../core/syncManager';
import { extractArticle, htmlToMarkdown, htmlToText, markdownToHtml } from '../contents/extractArticle';

let currentToastTimer = null;
let availablePlatforms = [];

document.addEventListener('DOMContentLoaded', async () => {
    await initializePage();
    setupEventListeners();
});

async function initializePage() {
    try {
        await loadPlatforms();
        await loadArticleData();
    } catch (error) {
        console.error('页面初始化失败:', error);
        showToast('页面加载失败，请重试', 'error');
    }
}

function setupEventListeners() {
    document.getElementById('publishButton').addEventListener('click', handlePublish);
    
    document.getElementById('selectAllPlatforms').addEventListener('change', handleSelectAll);
    
    document.getElementById('htmlToMarkdown').addEventListener('click', handleHtmlToMarkdown);
    document.getElementById('htmlToText').addEventListener('click', handleHtmlToText);
    document.getElementById('markdownToHtml').addEventListener('click', handleMarkdownToHtml);
    
    document.getElementById('saveDraftBtn').addEventListener('click', saveDraft);
    document.getElementById('loadDraftBtn').addEventListener('click', loadDraft);
    
    document.getElementById('closeResultBtn').addEventListener('click', hideResultModal);
    document.getElementById('viewLogsBtn').addEventListener('click', viewLogs);
    
    document.getElementById('title').addEventListener('input', () => {
        autoSaveDraft();
    });
    
    document.getElementById('content').addEventListener('input', () => {
        autoSaveDraft();
    });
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

async function loadPlatforms() {
    const platformsContainer = document.getElementById('platforms');
    const supportedPlatforms = await syncManager.getSupportedPlatforms();
    
    availablePlatforms = supportedPlatforms || [];
    
    if (availablePlatforms.length > 0) {
        availablePlatforms.forEach(platform => {
            createPlatformItem(platformsContainer, platform);
        });
    } else {
        platformsContainer.innerHTML = '<div style="text-align: center; padding: 20px; color: var(--text-secondary);">暂无可用于同步的平台</div>';
    }
}

function createPlatformItem(container, platform) {
    const platformItem = document.createElement('div');
    platformItem.classList.add('platform-item');
    platformItem.dataset.value = platform.value;

    const checkboxWrapper = document.createElement('div');
    checkboxWrapper.classList.add('checkbox-wrapper');
    
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.id = `platform-${platform.value}`;
    checkbox.name = 'platform';
    checkbox.value = platform.value;
    checkbox.classList.add('platform-checkbox');
    checkbox.addEventListener('change', () => {
        updatePlatformCount();
        updateSelectAllState();
    });
    
    checkboxWrapper.appendChild(checkbox);

    const label = document.createElement('label');
    label.setAttribute('for', `platform-${platform.value}`);
    label.classList.add('platform-label');
    label.textContent = platform.label;

    platformItem.appendChild(checkboxWrapper);
    platformItem.appendChild(label);
    
    platformItem.addEventListener('click', (e) => {
        if (e.target.type !== 'checkbox') {
            checkbox.checked = !checkbox.checked;
            updatePlatformCount();
            updateSelectAllState();
        }
    });

    container.appendChild(platformItem);
}

function updatePlatformCount() {
    const checkboxes = document.querySelectorAll('input[name="platform"]:checked');
    const count = checkboxes.length;
    const countElement = document.getElementById('platformCount');
    
    if (countElement) {
        countElement.textContent = `已选择 ${count} 个平台`;
    }
    
    const publishBtn = document.getElementById('publishButton');
    if (publishBtn) {
        publishBtn.disabled = count === 0;
    }
}

function updateSelectAllState() {
    const allCheckboxes = document.querySelectorAll('input[name="platform"]');
    const checkedCheckboxes = document.querySelectorAll('input[name="platform"]:checked');
    const selectAllCheckbox = document.getElementById('selectAllPlatforms');
    
    if (selectAllCheckbox) {
        selectAllCheckbox.checked = allCheckboxes.length > 0 && allCheckboxes.length === checkedCheckboxes.length;
    }
}

function handleSelectAll(e) {
    const isChecked = e.target.checked;
    const checkboxes = document.querySelectorAll('input[name="platform"]');
    
    checkboxes.forEach(checkbox => {
        checkbox.checked = isChecked;
    });
    
    updatePlatformCount();
}

async function loadArticleData() {
    const titleInput = document.getElementById('title');
    const contentDiv = document.getElementById('content');
    
    try {
        const result = await chrome.storage.local.get(['article']);
        
        if (result.article) {
            titleInput.value = result.article.title || "无标题";
            
            const promoteResult = await chrome.storage.local.get(['promoteToggle']);
            let content = result.article.content || "无内容";
            
            if (promoteResult.promoteToggle !== false) {
                content = addPromotion(content);
            }
            
            contentDiv.innerHTML = content;
            showToast('文章加载成功', 'success');
        } else {
            titleInput.value = '';
            titleInput.placeholder = '请输入文章标题';
            contentDiv.innerHTML = '<p style="color: var(--text-secondary); text-align: center; padding: 40px;">没有提取到文章内容，请手动输入或粘贴内容</p>';
            showToast('未找到文章内容', 'warning');
        }
    } catch (error) {
        console.error('加载文章数据失败:', error);
        showToast('加载文章失败', 'error');
    }
}

function addPromotion(content) {
    const params = new URLSearchParams(window.location.search);
    const currentUrl = params.get('currentUrl') || '';
    
    const sharcode = `<blockquote><p>本文使用 <a href="https://github.com/iAJue/Articlesync" target="_blank">文章同步助手</a> 同步.原文地址: <a target="_blank" href="${currentUrl}">${currentUrl}</a></p></blockquote>`;
    
    return content.trim() + sharcode;
}

function getArticleContent() {
    const contentDiv = document.getElementById('content');
    return contentDiv ? contentDiv.innerHTML : '';
}

function getArticleTitle() {
    const titleInput = document.getElementById('title');
    return titleInput ? titleInput.value.trim() : '';
}

function handleHtmlToMarkdown() {
    try {
        const htmlContent = getArticleContent();
        const markdownContent = htmlToMarkdown(htmlContent);
        document.getElementById('content').innerHTML = markdownContent;
        showToast('已转换为 Markdown 格式', 'success');
    } catch (error) {
        console.error('HTML 转 Markdown 失败:', error);
        showToast('转换失败', 'error');
    }
}

function handleHtmlToText() {
    try {
        const htmlContent = getArticleContent();
        const textContent = htmlToText(htmlContent);
        document.getElementById('content').innerText = textContent;
        showToast('已转换为纯文本', 'success');
    } catch (error) {
        console.error('HTML 转纯文本失败:', error);
        showToast('转换失败', 'error');
    }
}

function handleMarkdownToHtml() {
    try {
        const markdownContent = getArticleContent();
        const htmlContent = markdownToHtml(markdownContent);
        document.getElementById('content').innerHTML = htmlContent;
        showToast('已转换为 HTML 格式', 'success');
    } catch (error) {
        console.error('Markdown 转 HTML 失败:', error);
        showToast('转换失败', 'error');
    }
}

async function handlePublish() {
    const title = getArticleTitle();
    const content = getArticleContent();
    const selectedPlatforms = getSelectedPlatforms();

    if (!title) {
        showToast('请输入文章标题', 'warning');
        document.getElementById('title').focus();
        return;
    }

    if (!content || content === '<br>') {
        showToast('请输入文章内容', 'warning');
        document.getElementById('content').focus();
        return;
    }

    if (selectedPlatforms.length === 0) {
        showToast('请至少选择一个发布平台', 'warning');
        return;
    }

    if (confirm(`确定要将文章发布到 ${selectedPlatforms.length} 个平台吗？`)) {
        await publishToPlatforms(title, content, selectedPlatforms);
    }
}

function getSelectedPlatforms() {
    const checkboxes = document.querySelectorAll('input[name="platform"]:checked');
    return Array.from(checkboxes).map(el => {
        const platformValue = el.value;
        const platformLabel = document.querySelector(`label[for="platform-${el.value}"]`)?.textContent || el.value;
        return {
            value: platformValue,
            label: platformLabel
        };
    });
}

async function publishToPlatforms(title, content, platforms) {
    const loadingLayer = document.getElementById('loadingLayer');
    const loadingText = document.getElementById('loadingText');
    const progressBar = document.getElementById('progressBar');
    const progressText = document.getElementById('progressText');
    const publishBtn = document.getElementById('publishButton');

    loadingLayer.classList.remove('hidden');
    publishBtn.disabled = true;
    publishBtn.classList.add('saving');
    publishBtn.innerHTML = '<span class="loading-spinner"></span> 发布中...';

    const total = platforms.length;
    let completed = 0;
    const statusUpdates = [];

    for (const platform of platforms) {
        try {
            loadingText.textContent = `正在同步到 ${platform.label}...`;
            updateProgress(completed, total, progressBar, progressText);

            logOperation('publish_start', {
                platform: platform.label,
                title: title.substring(0, 50)
            });

            await syncManager.syncPost(platform.value, { 
                post_title: title, 
                post_content: content 
            });

            statusUpdates.push({
                platform: platform.label,
                status: 'success',
                message: '发布成功',
                title: title
            });

            logOperation('publish_success', {
                platform: platform.label,
                title: title.substring(0, 50)
            });

        } catch (error) {
            console.error(`发布到 ${platform.label} 失败:`, error);
            
            statusUpdates.push({
                platform: platform.label,
                status: 'failed',
                message: error.message || '发布失败',
                title: title
            });

            logOperation('publish_failed', {
                platform: platform.label,
                title: title.substring(0, 50),
                error: error.message
            });
        }

        completed++;
        updateProgress(completed, total, progressBar, progressText);
    }

    loadingText.textContent = '同步任务完成！';
    progressBar.style.width = '100%';
    progressText.textContent = `${total} / ${total}`;

    chrome.storage.local.set({ syncStatus: statusUpdates }, () => {
        setTimeout(() => {
            loadingLayer.classList.add('hidden');
            showResultModal(statusUpdates);
            
            publishBtn.disabled = false;
            publishBtn.classList.remove('saving');
            publishBtn.innerHTML = `
                <svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" />
                </svg>
                发布文章
            `;
        }, 1000);
    });
}

function updateProgress(current, total, progressBar, progressText) {
    const percentage = total > 0 ? (current / total) * 100 : 0;
    progressBar.style.width = `${percentage}%`;
    progressText.textContent = `${current} / ${total}`;
}

function showResultModal(statusUpdates) {
    const modal = document.getElementById('resultModal');
    const resultTitle = document.getElementById('resultTitle');
    const resultSubtitle = document.getElementById('resultSubtitle');
    const resultList = document.getElementById('resultList');

    const successCount = statusUpdates.filter(s => s.status === 'success').length;
    const failedCount = statusUpdates.filter(s => s.status === 'failed').length;

    if (failedCount === 0) {
        resultTitle.textContent = '发布成功！';
        resultSubtitle.textContent = `全部 ${successCount} 个平台发布成功`;
    } else if (successCount === 0) {
        resultTitle.textContent = '发布失败';
        resultSubtitle.textContent = `全部 ${failedCount} 个平台发布失败`;
    } else {
        resultTitle.textContent = '发布完成';
        resultSubtitle.textContent = `${successCount} 个成功，${failedCount} 个失败`;
    }

    resultList.innerHTML = '';
    
    statusUpdates.forEach(update => {
        const item = document.createElement('div');
        item.classList.add('result-item', update.status);
        
        const icon = document.createElement('svg');
        icon.classList.add('result-icon', update.status);
        icon.setAttribute('viewBox', '0 0 24 24');
        icon.setAttribute('fill', 'none');
        icon.setAttribute('stroke', 'currentColor');
        icon.setAttribute('stroke-width', '2');
        
        if (update.status === 'success') {
            icon.innerHTML = '<path d="M20 6L9 17l-5-5" />';
        } else {
            icon.innerHTML = '<path d="M6 18L18 6M6 6l12 12" />';
        }
        
        const info = document.createElement('div');
        info.classList.add('result-info');
        
        const platformName = document.createElement('div');
        platformName.classList.add('result-platform');
        platformName.textContent = update.platform;
        
        const message = document.createElement('div');
        message.classList.add('result-message');
        message.textContent = update.message;
        
        info.appendChild(platformName);
        info.appendChild(message);
        
        item.appendChild(icon);
        item.appendChild(info);
        
        resultList.appendChild(item);
    });

    modal.classList.remove('hidden');
}

function hideResultModal() {
    const modal = document.getElementById('resultModal');
    if (modal) {
        modal.classList.add('hidden');
    }
}

function viewLogs() {
    showToast('日志功能开发中...', 'info');
}

let autoSaveTimer = null;

function autoSaveDraft() {
    if (autoSaveTimer) {
        clearTimeout(autoSaveTimer);
    }
    
    autoSaveTimer = setTimeout(() => {
        saveDraft(true);
    }, 5000);
}

function saveDraft(isAutoSave = false) {
    const title = getArticleTitle();
    const content = getArticleContent();
    
    if (!title && (!content || content === '<br>')) {
        if (!isAutoSave) {
            showToast('没有内容可保存', 'warning');
        }
        return;
    }

    const draft = {
        title: title,
        content: content,
        savedAt: new Date().toISOString()
    };

    chrome.storage.local.set({ currentDraft: draft }, () => {
        if (!isAutoSave) {
            showToast('草稿已保存', 'success');
        }
        console.log('草稿自动保存:', draft.savedAt);
    });

    logOperation('save_draft', {
        title: title.substring(0, 50),
        isAutoSave: isAutoSave
    });
}

function loadDraft() {
    chrome.storage.local.get(['currentDraft'], (result) => {
        if (result.currentDraft) {
            const { title, content, savedAt } = result.currentDraft;
            
            const savedDate = new Date(savedAt);
            const formattedDate = savedDate.toLocaleString('zh-CN');
            
            if (confirm(`找到 ${formattedDate} 保存的草稿，是否加载？`)) {
                document.getElementById('title').value = title || '';
                document.getElementById('content').innerHTML = content || '';
                showToast('草稿加载成功', 'success');
                
                logOperation('load_draft', {
                    title: title?.substring(0, 50),
                    savedAt: savedAt
                });
            }
        } else {
            showToast('暂无保存的草稿', 'warning');
        }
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
    saveDraft,
    loadDraft,
    logOperation
};
