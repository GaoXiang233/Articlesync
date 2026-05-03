import adapters from '../adapters/adapters';

class SyncManager {
    constructor() {
        this.adapters = {};
        this.accountManagers = {};
        this.registerAdapters();
    }

    registerAdapters() {
        adapters.forEach(adapter => {
            this.registerAdapter(adapter);
        });
    }

    registerAdapter(adapter) {
        this.adapters[adapter.type] = adapter;
    }

    getAdapter(platformName) {
        const adapter = this.adapters[platformName];
        if (!adapter) {
            throw new Error(`Adapter for platform ${platformName} not found.`);
        }
        return adapter;
    }

    async getSupportedPlatforms() {
        const platforms = [];
        for (const platformName in this.adapters) {
            const adapter = this.adapters[platformName];
            platforms.push({
                value: adapter.type,
                label: adapter.name,
            });
        }
        return platforms;
    }

    async getAvailablePlatforms() {
        const availablePlatforms = [];
        for (const platformName in this.adapters) {
            const adapter = this.adapters[platformName];
            try {
                const metadata = await adapter.getMetaData();
                availablePlatforms.push({
                    value: adapter.type,
                    label: adapter.name,
                    metadata: metadata,
                    isLoggedIn: true
                });
            } catch (error) {
                console.log(`平台 ${adapter.name} 未登录:`, error.message);
            }
        }
        return availablePlatforms;
    }

    async getPlatformMeta(platformName) {
        const adapter = this.getAdapter(platformName);
        return await adapter.getMetaData();
    }

    async syncPost(platformName, post) {
        const adapter = this.getAdapter(platformName);
        
        const validation = adapter.validatePost(post);
        if (!validation.isValid) {
            throw new Error(validation.errors.join(', '));
        }
        
        const processedPost = adapter.preProcessPost(post);
        
        adapter.logOperation('sync_post_start', {
            platform: platformName,
            title: post.post_title?.substring(0, 50)
        });
        
        try {
            const result = await adapter.requestWithRetry(async () => {
                return await adapter.addPost(processedPost);
            });
            
            adapter.logOperation('sync_post_success', {
                platform: platformName,
                title: post.post_title?.substring(0, 50),
                result: result
            });
            
            return result;
        } catch (error) {
            adapter.logOperation('sync_post_failed', {
                platform: platformName,
                title: post.post_title?.substring(0, 50),
                error: error.message
            });
            
            throw error;
        }
    }

    async editPost(platformName, post_id, post) {
        const adapter = this.getAdapter(platformName);
        
        const validation = adapter.validatePost(post);
        if (!validation.isValid) {
            throw new Error(validation.errors.join(', '));
        }
        
        const processedPost = adapter.preProcessPost(post);
        
        adapter.logOperation('edit_post_start', {
            platform: platformName,
            postId: post_id,
            title: post.post_title?.substring(0, 50)
        });
        
        try {
            const result = await adapter.requestWithRetry(async () => {
                return await adapter.editPost(processedPost, post_id);
            });
            
            adapter.logOperation('edit_post_success', {
                platform: platformName,
                postId: post_id,
                title: post.post_title?.substring(0, 50)
            });
            
            return result;
        } catch (error) {
            adapter.logOperation('edit_post_failed', {
                platform: platformName,
                postId: post_id,
                title: post.post_title?.substring(0, 50),
                error: error.message
            });
            
            throw error;
        }
    }

    async syncToMultiplePlatforms(post, platformNames, options = {}) {
        const results = [];
        const total = platformNames.length;
        let completed = 0;
        
        const onProgress = options.onProgress || (() => {});
        
        for (const platformName of platformNames) {
            const platform = this.adapters[platformName];
            const platformLabel = platform?.name || platformName;
            
            onProgress({
                current: completed,
                total: total,
                platform: platformLabel,
                status: 'pending'
            });
            
            try {
                const result = await this.syncPost(platformName, post);
                
                results.push({
                    platform: platformLabel,
                    platformValue: platformName,
                    status: 'success',
                    message: '发布成功',
                    result: result,
                    title: post.post_title
                });
                
                onProgress({
                    current: completed + 1,
                    total: total,
                    platform: platformLabel,
                    status: 'success'
                });
                
            } catch (error) {
                results.push({
                    platform: platformLabel,
                    platformValue: platformName,
                    status: 'failed',
                    message: error.message || '发布失败',
                    error: error,
                    title: post.post_title
                });
                
                onProgress({
                    current: completed + 1,
                    total: total,
                    platform: platformLabel,
                    status: 'failed',
                    error: error
                });
            }
            
            completed++;
        }
        
        this._saveSyncStatus(results);
        
        return {
            results: results,
            summary: {
                total: total,
                success: results.filter(r => r.status === 'success').length,
                failed: results.filter(r => r.status === 'failed').length
            }
        };
    }

    async _saveSyncStatus(statusUpdates) {
        try {
            const result = await chrome.storage.local.get(['syncStatus']);
            const existingStatus = result.syncStatus || [];
            
            const allStatus = [...statusUpdates, ...existingStatus].slice(0, 50);
            
            await chrome.storage.local.set({ syncStatus: allStatus });
            
        } catch (error) {
            console.error('保存同步状态失败:', error);
        }
    }

    async getPlatformSettings(platformName) {
        const adapter = this.getAdapter(platformName);
        return await adapter.getPlatformSettings();
    }

    async savePlatformSettings(platformName, settings) {
        const adapter = this.getAdapter(platformName);
        return await adapter.savePlatformSettings(settings);
    }

    async saveDraft(platformName, post, draftId = null) {
        const adapter = this.getAdapter(platformName);
        return await adapter.saveDraft(post, draftId);
    }

    async loadDraft(platformName, draftId) {
        const adapter = this.getAdapter(platformName);
        return await adapter.loadDraft(draftId);
    }

    async loadAllDrafts(platformName) {
        const adapter = this.getAdapter(platformName);
        return await adapter.loadAllDrafts();
    }

    async deleteDraft(platformName, draftId) {
        const adapter = this.getAdapter(platformName);
        return await adapter.deleteDraft(draftId);
    }

    async checkAllLoginStatus() {
        const statusMap = {};
        
        for (const platformName in this.adapters) {
            const adapter = this.adapters[platformName];
            try {
                const status = await adapter.checkLoginStatus();
                statusMap[platformName] = {
                    ...status,
                    name: adapter.name
                };
            } catch (error) {
                statusMap[platformName] = {
                    isLoggedIn: false,
                    error: error.message,
                    name: adapter.name
                };
            }
        }
        
        return statusMap;
    }

    async getOperationLogs(limit = 50) {
        try {
            const result = await chrome.storage.local.get(['operationLogs']);
            const logs = result.operationLogs || [];
            return logs.slice(0, limit);
        } catch (error) {
            console.error('获取操作日志失败:', error);
            return [];
        }
    }

    async clearOperationLogs() {
        try {
            await chrome.storage.local.set({ operationLogs: [] });
            return true;
        } catch (error) {
            console.error('清除操作日志失败:', error);
            return false;
        }
    }

    async validateAllPosts(post, platformNames) {
        const validationResults = [];
        
        for (const platformName of platformNames) {
            const adapter = this.getAdapter(platformName);
            const validation = adapter.validatePost(post);
            
            validationResults.push({
                platform: platformName,
                platformName: adapter.name,
                isValid: validation.isValid,
                errors: validation.errors
            });
        }
        
        return validationResults;
    }

    setTagsForPlatform(platformName, tags) {
        const adapter = this.getAdapter(platformName);
        adapter.setTags(tags);
    }

    addTagForPlatform(platformName, tag) {
        const adapter = this.getAdapter(platformName);
        adapter.addTag(tag);
    }

    getTagsForPlatform(platformName) {
        const adapter = this.getAdapter(platformName);
        return adapter.getTags();
    }

    setCategoriesForPlatform(platformName, categories) {
        const adapter = this.getAdapter(platformName);
        adapter.setCategories(categories);
    }

    addCategoryForPlatform(platformName, category) {
        const adapter = this.getAdapter(platformName);
        adapter.addCategory(category);
    }

    getCategoriesForPlatform(platformName) {
        const adapter = this.getAdapter(platformName);
        return adapter.getCategories();
    }
}

export default new SyncManager();
