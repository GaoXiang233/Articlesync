export default class BaseAdapter {
    constructor() {
        if (new.target === BaseAdapter) {
            throw new Error("Cannot instantiate BaseAdapter directly.");
        }
        
        this.version = '1.0';
        this.type = 'base';
        this.name = 'Base Adapter';
        this.config = {
            maxRetries: 3,
            retryDelay: 1000,
            timeout: 30000
        };
        this._tags = [];
        this._categories = [];
        this._accountInfo = null;
    }

    getMetaData() {
        throw new Error("getMetaData() must be implemented.");
    }

    addPost(post) {
        throw new Error("addPost() must be implemented.");
    }

    editPost(post, post_id) {
        throw new Error("editPost() must be implemented.");
    }

    uploadFile(file) {
        throw new Error("uploadFile() must be implemented.");
    }

    async checkLoginStatus() {
        try {
            const metadata = await this.getMetaData();
            return {
                isLoggedIn: true,
                metadata: metadata
            };
        } catch (error) {
            console.log(`适配器 ${this.name} 未登录:`, error.message);
            return {
                isLoggedIn: false,
                error: error.message
            };
        }
    }

    async requestWithRetry(requestFn, options = {}) {
        const maxRetries = options.maxRetries || this.config.maxRetries;
        const retryDelay = options.retryDelay || this.config.retryDelay;
        
        let lastError = null;
        
        for (let attempt = 0; attempt < maxRetries; attempt++) {
            try {
                return await requestFn();
            } catch (error) {
                lastError = error;
                console.warn(`请求失败，尝试次数: ${attempt + 1}/${maxRetries}`);
                
                if (attempt < maxRetries - 1) {
                    await this._delay(retryDelay * (attempt + 1));
                }
            }
        }
        
        throw lastError;
    }

    _delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    setTags(tags) {
        if (!Array.isArray(tags)) {
            throw new Error('Tags must be an array');
        }
        this._tags = tags.map(tag => String(tag).trim()).filter(Boolean);
        return this;
    }

    addTag(tag) {
        const cleanedTag = String(tag).trim();
        if (cleanedTag && !this._tags.includes(cleanedTag)) {
            this._tags.push(cleanedTag);
        }
        return this;
    }

    removeTag(tag) {
        const index = this._tags.indexOf(String(tag).trim());
        if (index > -1) {
            this._tags.splice(index, 1);
        }
        return this;
    }

    getTags() {
        return [...this._tags];
    }

    clearTags() {
        this._tags = [];
        return this;
    }

    setCategories(categories) {
        if (!Array.isArray(categories)) {
            throw new Error('Categories must be an array');
        }
        this._categories = categories.map(cat => String(cat).trim()).filter(Boolean);
        return this;
    }

    addCategory(category) {
        const cleanedCategory = String(category).trim();
        if (cleanedCategory && !this._categories.includes(cleanedCategory)) {
            this._categories.push(cleanedCategory);
        }
        return this;
    }

    removeCategory(category) {
        const index = this._categories.indexOf(String(category).trim());
        if (index > -1) {
            this._categories.splice(index, 1);
        }
        return this;
    }

    getCategories() {
        return [...this._categories];
    }

    clearCategories() {
        this._categories = [];
        return this;
    }

    formatTagsForPost() {
        return this._tags.join(',');
    }

    formatCategoriesForPost() {
        return this._categories;
    }

    preProcessPost(post) {
        const processedPost = { ...post };
        
        if (this._tags.length > 0) {
            processedPost.tags = this._tags;
        }
        
        if (this._categories.length > 0) {
            processedPost.categories = this._categories;
        }
        
        return processedPost;
    }

    validatePost(post) {
        const errors = [];
        
        if (!post.post_title || !post.post_title.trim()) {
            errors.push('文章标题不能为空');
        }
        
        if (!post.post_content || !post.post_content.trim()) {
            errors.push('文章内容不能为空');
        }
        
        if (post.post_title && post.post_title.length > 200) {
            errors.push('文章标题超过200个字符');
        }
        
        return {
            isValid: errors.length === 0,
            errors: errors
        };
    }

    async saveDraft(post, draftId = null) {
        const draftData = {
            id: draftId || `draft_${Date.now()}`,
            title: post.post_title,
            content: post.post_content,
            tags: this.getTags(),
            categories: this.getCategories(),
            platform: this.type,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };

        try {
            const result = await chrome.storage.local.get(['drafts']);
            const drafts = result.drafts || {};
            
            if (!drafts[this.type]) {
                drafts[this.type] = [];
            }
            
            const existingIndex = drafts[this.type].findIndex(d => d.id === draftData.id);
            
            if (existingIndex > -1) {
                draftData.createdAt = drafts[this.type][existingIndex].createdAt;
                drafts[this.type][existingIndex] = draftData;
            } else {
                drafts[this.type].push(draftData);
            }

            await chrome.storage.local.set({ drafts });
            
            console.log(`草稿已保存: ${draftData.id}`);
            return draftData;
        } catch (error) {
            console.error('保存草稿失败:', error);
            throw error;
        }
    }

    async loadDraft(draftId) {
        try {
            const result = await chrome.storage.local.get(['drafts']);
            const drafts = result.drafts || {};
            const platformDrafts = drafts[this.type] || [];
            
            return platformDrafts.find(d => d.id === draftId);
        } catch (error) {
            console.error('加载草稿失败:', error);
            return null;
        }
    }

    async loadAllDrafts() {
        try {
            const result = await chrome.storage.local.get(['drafts']);
            const drafts = result.drafts || {};
            return drafts[this.type] || [];
        } catch (error) {
            console.error('加载所有草稿失败:', error);
            return [];
        }
    }

    async deleteDraft(draftId) {
        try {
            const result = await chrome.storage.local.get(['drafts']);
            const drafts = result.drafts || {};
            
            if (drafts[this.type]) {
                const index = drafts[this.type].findIndex(d => d.id === draftId);
                if (index > -1) {
                    drafts[this.type].splice(index, 1);
                    await chrome.storage.local.set({ drafts });
                    console.log(`草稿已删除: ${draftId}`);
                    return true;
                }
            }
            
            return false;
        } catch (error) {
            console.error('删除草稿失败:', error);
            throw error;
        }
    }

    async getPlatformSettings() {
        try {
            const result = await chrome.storage.local.get(['platformSettings']);
            const settings = result.platformSettings || {};
            return settings[this.type] || {};
        } catch (error) {
            console.error('获取平台设置失败:', error);
            return {};
        }
    }

    async savePlatformSettings(settings) {
        try {
            const result = await chrome.storage.local.get(['platformSettings']);
            const allSettings = result.platformSettings || {};
            allSettings[this.type] = {
                ...allSettings[this.type],
                ...settings,
                updatedAt: new Date().toISOString()
            };
            await chrome.storage.local.set({ platformSettings: allSettings });
            console.log(`平台设置已保存: ${this.type}`);
            return allSettings[this.type];
        } catch (error) {
            console.error('保存平台设置失败:', error);
            throw error;
        }
    }

    buildErrorResponse(error, context = '') {
        return {
            success: false,
            error: error.message || error,
            context: context,
            platform: this.type,
            timestamp: new Date().toISOString()
        };
    }

    buildSuccessResponse(data, message = '') {
        return {
            success: true,
            data: data,
            message: message,
            platform: this.type,
            timestamp: new Date().toISOString()
        };
    }

    logOperation(action, details = {}) {
        chrome.storage.local.get(['operationLogs'], (result) => {
            const logs = result.operationLogs || [];
            
            logs.unshift({
                timestamp: new Date().toISOString(),
                platform: this.type,
                action: action,
                details: details
            });

            if (logs.length > 100) {
                logs.splice(100);
            }

            chrome.storage.local.set({ operationLogs: logs });
        });
    }
}
