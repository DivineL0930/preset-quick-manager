const EXTENSION_NAME = 'preset-quick-manager';

const PRESET_TYPES = [
    { id: 'openai', label: '聊天补全 (Chat Completion)' },
    { id: 'textgenerationwebui', label: '文本补全 (Text Completion)' },
    { id: 'instruct', label: '指令模式 (Instruct)' },
    { id: 'context', label: '上下文模板 (Context)' },
    { id: 'sysprompt', label: '系统提示词 (System Prompt)' },
];

const panelRefreshCallbacks = [];

function refreshAllPanels() {
    for (const fn of panelRefreshCallbacks) {
        try {
            fn();
        } catch (err) {
            console.error(`[${EXTENSION_NAME}] 刷新面板失败`, err);
        }
    }
}

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function getManager(apiId) {
    const context = SillyTavern.getContext();
    if (typeof context.getPresetManager !== 'function') return null;
    return context.getPresetManager(apiId);
}

function getPresetsInfo(apiId) {
    const manager = getManager(apiId);
    if (!manager) return { names: [], activeName: null, manager: null };

    const names = typeof manager.getAllPresets === 'function' ? [...manager.getAllPresets()] : [];
    const activeName = typeof manager.getSelectedPresetName === 'function' ? manager.getSelectedPresetName() : null;

    return {
        names: names.sort((a, b) => a.localeCompare(b, 'zh-CN')),
        activeName,
        manager,
    };
}

function getPresetData(apiId, name) {
    const manager = getManager(apiId);
    if (!manager) return null;

    if (typeof manager.getCompletionPresetByName === 'function') {
        const data = manager.getCompletionPresetByName(name);
        if (data) return data;
    }

    if (typeof manager.getPresetList === 'function') {
        const list = manager.getPresetList();
        const { presets, preset_names } = list || {};
        if (!presets || !preset_names) return null;

        if (Array.isArray(preset_names)) {
            const idx = preset_names.indexOf(name);
            return idx !== -1 ? presets[idx] : null;
        } else if (typeof preset_names === 'object') {
            const idx = preset_names[name];
            return idx !== undefined ? presets[idx] : null;
        }
    }
    return null;
}

async function deletePresetByName(apiId, name) {
    const context = SillyTavern.getContext();
    const manager = getManager(apiId);
    const targetApiId = manager?.apiId || apiId;

    const response = await fetch('/api/presets/delete', {
        method: 'POST',
        headers: context.getRequestHeaders(),
        body: JSON.stringify({ name, apiId: targetApiId }),
    });

    if (response.ok && manager?.select) {
        $(manager.select)
            .find('option')
            .filter((_, el) => $(el).text() === name || $(el).val() === name)
            .remove();
    }

    return response.ok;
}

function renderChatCompletionView(data) {
    const params = [
        ['温度 (Temp)', data.temperature],
        ['Top P', data.top_p],
        ['Top K', data.top_k],
        ['上下文上限', data.openai_max_context],
        ['最大回复', data.openai_max_tokens],
        ['频率惩罚', data.frequency_penalty],
        ['存在惩罚', data.presence_penalty],
    ].filter(([, v]) => v !== undefined && v !== null);

    let html = '';

    if (params.length > 0) {
        html += `<div class="pqm_params_grid">`;
        for (const [label, val] of params) {
            html += `<div class="pqm_param_chip"><span>${escapeHtml(label)}</span><b>${escapeHtml(val)}</b></div>`;
        }
        html += `</div>`;
    }

    if (Array.isArray(data.prompts) && data.prompts.length > 0) {
        const enabledMap = new Map();
        const orderIds = [];

        if (Array.isArray(data.prompt_order) && data.prompt_order.length > 0) {
            const orderBlock =
                data.prompt_order.find(p => p.character_id === 100001) ||
                data.prompt_order[data.prompt_order.length - 1];

            if (Array.isArray(orderBlock?.order)) {
                for (const item of orderBlock.order) {
                    enabledMap.set(item.identifier, Boolean(item.enabled));
                    orderIds.push(item.identifier);
                }
            }
        }

        const promptMap = new Map(data.prompts.map(p => [p.identifier, p]));
        const orderedPrompts = [];

        for (const id of orderIds) {
            if (promptMap.has(id)) {
                orderedPrompts.push(promptMap.get(id));
                promptMap.delete(id);
            }
        }
        for (const rest of promptMap.values()) {
            orderedPrompts.push(rest);
        }

        html += `<div class="pqm_section_title">提示词条目 (${orderedPrompts.length})</div>`;
        html += `<div class="pqm_prompts_list">`;

        for (const p of orderedPrompts) {
            const isEnabled = enabledMap.has(p.identifier) ? enabledMap.get(p.identifier) : p.enabled !== false;
            const role = p.role || 'system';
            const title = p.name || p.identifier || '未命名条目';
            const content = p.content || '';
            const isMarker = Boolean(p.marker);

            html += `
                <details class="pqm_prompt_card ${isEnabled ? '' : 'pqm_prompt_disabled'}">
                    <summary class="pqm_prompt_header">
                        <span class="pqm_badge ${isEnabled ? 'pqm_badge_on' : 'pqm_badge_off'}">${isEnabled ? '开' : '关'}</span>
                        <span class="pqm_badge pqm_badge_role">${escapeHtml(role)}</span>
                        <span class="pqm_prompt_name">${escapeHtml(title)}</span>
                        ${isMarker ? '<span class="pqm_badge pqm_badge_marker">占位符</span>' : ''}
                    </summary>
                    <pre class="pqm_prompt_body">${content ? escapeHtml(content) : '（空内容 / 仅占位）'}</pre>
                </details>
            `;
        }
        html += `</div>`;
    } else {
        html += `<div class="pqm_empty">该预设不含 prompts 条目，请切换到“原始 JSON”查看。</div>`;
    }

    return html;
}

function openPreviewModal(apiId, name) {
    $('#pqm_modal_backdrop').remove();

    const data = getPresetData(apiId, name);
    const jsonText = data ? JSON.stringify(data, null, 2) : '无法读取该预设内容（可能需要刷新页面后重试）。';
    const isChatPreset = apiId === 'openai' && data && typeof data === 'object';

    const modalHtml = `
    <div id="pqm_modal_backdrop" class="pqm_modal_backdrop">
        <div class="pqm_modal">
            <div class="pqm_modal_header">
                <div class="pqm_modal_title" title="${escapeHtml(name)}">${escapeHtml(name)}</div>
                <button id="pqm_modal_close" class="menu_button pqm_icon_btn" title="关闭">
                    <i class="fa-solid fa-xmark"></i>
                </button>
            </div>

            <div class="pqm_modal_tabs">
                ${isChatPreset ? '<button class="menu_button pqm_tab_btn active" data-tab="pretty">条目视图</button>' : ''}
                <button class="menu_button pqm_tab_btn ${isChatPreset ? '' : 'active'}" data-tab="raw">原始 JSON</button>
                <button id="pqm_copy_json" class="menu_button pqm_copy_btn">
                    <i class="fa-regular fa-copy"></i> 复制 JSON
                </button>
            </div>

            <div class="pqm_modal_body">
                ${isChatPreset ? `<div id="pqm_view_pretty" class="pqm_tab_panel">${renderChatCompletionView(data)}</div>` : ''}
                <div id="pqm_view_raw" class="pqm_tab_panel" style="${isChatPreset ? 'display:none;' : ''}">
                    <pre class="pqm_raw_json">${escapeHtml(jsonText)}</pre>
                </div>
            </div>

            <div class="pqm_modal_footer">
                <button id="pqm_modal_delete" class="menu_button pqm_danger_btn">
                    <i class="fa-solid fa-trash"></i> 删除此预设
                </button>
                <button id="pqm_modal_close_bottom" class="menu_button">关闭</button>
            </div>
        </div>
    </div>`;

    $('body').append(modalHtml);

    const closeModal = () => $('#pqm_modal_backdrop').remove();

    $('#pqm_modal_close, #pqm_modal_close_bottom').on('click', closeModal);
    $('#pqm_modal_backdrop').on('click', function (e) {
        if (e.target === this) closeModal();
    });

    $('#pqm_modal_backdrop .pqm_tab_btn').on('click', function () {
        const tab = $(this).data('tab');
        $('#pqm_modal_backdrop .pqm_tab_btn').removeClass('active');
        $(this).addClass('active');
        $('#pqm_view_pretty').toggle(tab === 'pretty');
        $('#pqm_view_raw').toggle(tab === 'raw');
    });

    $('#pqm_copy_json').on('click', async () => {
        try {
            await navigator.clipboard.writeText(jsonText);
            toastr.success('已复制预设 JSON');
        } catch {
            toastr.warning('复制失败，请手动选中复制');
        }
    });

    $('#pqm_modal_delete').on('click', async () => {
        if (!confirm(`确定要永久删除预设「${name}」吗？此操作无法撤销。`)) return;
        const ok = await deletePresetByName(apiId, name);
        if (ok) {
            toastr.success(`已删除预设：${name}`);
            closeModal();
            refreshAllPanels();
        } else {
            toastr.error(`删除失败：${name}`);
        }
    });
}

/**
 * 创建一个独立的预设管理面板实例（可同时挂载到多个位置）
 */
function createPanelInstance() {
    let currentApiId = 'openai';
    let currentNames = [];
    let currentActiveName = null;

    const optionsHtml = PRESET_TYPES.map(
        t => `<option value="${t.id}">${escapeHtml(t.label)}</option>`
    ).join('');

    const $root = $(`
    <div class="preset_quick_manager extension_container">
        <div class="inline-drawer">
            <div class="inline-drawer-toggle inline-drawer-header">
                <b>预设快速查看与清理器</b>
                <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
            </div>
            <div class="inline-drawer-content">
                <div class="pqm_top_row">
                    <select class="pqm_type_select text_pole">${optionsHtml}</select>
                    <button class="pqm_refresh_btn menu_button" title="刷新预设列表">
                        <i class="fa-solid fa-rotate"></i>
                    </button>
                </div>

                <div class="pqm_toolbar">
                    <input type="text" class="pqm_search text_pole" placeholder="搜索预设名称...">
                    <div class="pqm_toolbar_btns">
                        <button class="pqm_select_all menu_button">全选</button>
                        <button class="pqm_select_none menu_button">取消</button>
                    </div>
                </div>

                <div class="pqm_stats">点击刷新或展开加载预设列表</div>

                <div class="pqm_list"></div>

                <div class="pqm_footer">
                    <small class="pqm_tip">点击预设名称可快速查看内容；删除当前正在使用的预设后建议刷新页面。</small>
                    <button class="pqm_delete_btn menu_button pqm_danger_btn" disabled>删除选中</button>
                </div>
            </div>
        </div>
    </div>`);

    const $typeSelect = $root.find('.pqm_type_select');
    const $refreshBtn = $root.find('.pqm_refresh_btn');
    const $search = $root.find('.pqm_search');
    const $stats = $root.find('.pqm_stats');
    const $list = $root.find('.pqm_list');
    const $deleteBtn = $root.find('.pqm_delete_btn');

    function updateSelectedCount() {
        const count = $list.find('.pqm_checkbox:checked').length;
        $deleteBtn
            .prop('disabled', count === 0)
            .text(count > 0 ? `删除选中 (${count})` : '删除选中');
    }

    function renderList(keyword = '') {
        $list.empty();

        const filtered = keyword
            ? currentNames.filter(n => n.toLowerCase().includes(keyword.toLowerCase()))
            : currentNames;

        if (filtered.length === 0) {
            $list.append('<div class="pqm_empty">没有找到符合条件的预设。</div>');
            updateSelectedCount();
            return;
        }

        for (const name of filtered) {
            const isActive = name === currentActiveName;
            const $row = $(`
                <div class="pqm_item">
                    <input type="checkbox" class="pqm_checkbox" value="${escapeHtml(name)}">
                    <div class="pqm_name_wrap" title="点击查看内容：${escapeHtml(name)}">
                        <span class="pqm_name">${escapeHtml(name)}</span>
                        ${isActive ? '<span class="pqm_active_tag">当前使用</span>' : ''}
                    </div>
                    <button class="menu_button pqm_view_btn" title="查看内容">
                        <i class="fa-regular fa-eye"></i>
                    </button>
                </div>
            `);

            const openView = () => openPreviewModal(currentApiId, name);
            $row.find('.pqm_name_wrap, .pqm_view_btn').on('click', openView);

            $list.append($row);
        }

        updateSelectedCount();
    }

    function loadList() {
        currentApiId = $typeSelect.val();
        const info = getPresetsInfo(currentApiId);
        currentNames = info.names;
        currentActiveName = info.activeName;

        $stats.text(`共 ${currentNames.length} 个预设`);
        renderList($search.val());
    }

    panelRefreshCallbacks.push(loadList);

    $root.find('.inline-drawer-toggle').on('click', () => {
        setTimeout(loadList, 50);
    });

    $typeSelect.on('change', () => {
        $search.val('');
        loadList();
    });

    $refreshBtn.on('click', loadList);

    $search.on('input', function () {
        renderList($(this).val());
    });

    $root.find('.pqm_select_all').on('click', () => {
        $list.find('.pqm_checkbox').prop('checked', true);
        updateSelectedCount();
    });

    $root.find('.pqm_select_none').on('click', () => {
        $list.find('.pqm_checkbox').prop('checked', false);
        updateSelectedCount();
    });

    $list.on('change', '.pqm_checkbox', updateSelectedCount);

    $deleteBtn.on('click', async () => {
        const selected = $list.find('.pqm_checkbox:checked')
            .map((_, el) => $(el).val())
            .get();

        if (selected.length === 0) return;

        const includesActive = selected.includes(currentActiveName);
        const warning = includesActive ? '\n\n⚠️ 注意：选中项包含当前正在使用的预设！' : '';

        const confirmed = confirm(
            `确定要永久删除这 ${selected.length} 个预设吗？此操作无法撤销。${warning}\n\n` +
            selected.slice(0, 10).join('\n') +
            (selected.length > 10 ? `\n...等共 ${selected.length} 个` : '')
        );
        if (!confirmed) return;

        $deleteBtn.prop('disabled', true).text('正在删除...');

        let successCount = 0;
        for (const name of selected) {
            try {
                const ok = await deletePresetByName(currentApiId, name);
                if (ok) successCount++;
            } catch (err) {
                console.error(`[${EXTENSION_NAME}] 删除失败: ${name}`, err);
            }
        }

        toastr.success(`已成功删除 ${successCount} / ${selected.length} 个预设`);
        refreshAllPanels();
    });

    return $root;
}

jQuery(async () => {
    // 1. 保留在「扩展」面板中
    $('#extensions_settings').append(createPanelInstance());

    // 2. 同时嵌入「对话补全预设」下拉框下方
    const $presetRow = $('#settings_preset_openai').closest('.flex-container');
    if ($presetRow.length) {
        $presetRow.after(createPanelInstance());
    }
});