/* global window, fetch, document */
// E-commerce suite workbench (Client half of @local/ecom-suite).
// A single page registered into the `main` slot under key `ecom-suite`, with
// a sidebar launcher. It talks to the Host half over same-origin REST routes
// under /api/ecom-suite, so the page and the agent tools share one domain.
window.__ModuleLoader__.load({
  id: '@zacardfang/dsh-ecom-suite',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useRef, useCallback } = React

    const API = '/api/ecom-suite'
    const TYPES = [
      { key: 'whiteBg', label: '白底图' },
      { key: 'sellPoint', label: '卖点图' },
      { key: 'scene', label: '场景图' },
      { key: 'closeUp', label: '特写图' },
      { key: 'closeUpWhite', label: '白底特写图' },
      { key: 'sizeChart', label: '商品尺寸图' },
      { key: 'aPlus', label: 'A+ 模块图' },
      { key: 'detail', label: '详情图' },
    ]
    const RATIO_PRESETS = [
      ['', '跟随平台默认'],
      ['1:1', '1:1 方形'],
      ['3:4', '3:4 竖版'],
      ['4:3', '4:3 横版'],
      ['4:5', '4:5 竖版'],
      ['5:4', '5:4 横版'],
      ['2:3', '2:3 竖版'],
      ['3:2', '3:2 横版'],
      ['9:16', '9:16 竖屏'],
      ['16:9', '16:9 横屏'],
      ['2:1', '2:1 宽幅'],
      ['1:2', '1:2 长幅'],
      ['__custom__', '自定比例…'],
    ]
    const LANGUAGE_OPTIONS = [
      ['', '跟随平台默认'],
      ['English', 'English · 英语'],
      ['简体中文', '简体中文'],
      ['繁體中文', '繁體中文'],
      ['日本語', '日本語 · 日语'],
      ['한국어', '한국어 · 韩语'],
      ['Español', 'Español · 西班牙语'],
      ['Português', 'Português · 葡萄牙语'],
      ['Français', 'Français · 法语'],
      ['Deutsch', 'Deutsch · 德语'],
      ['Italiano', 'Italiano · 意大利语'],
      ['Русский', 'Русский · 俄语'],
      ['Bahasa Indonesia', 'Bahasa Indonesia · 印尼语'],
      ['ไทย', 'ไทย · 泰语'],
      ['Tiếng Việt', 'Tiếng Việt · 越南语'],
      ['Türkçe', 'Türkçe · 土耳其语'],
      ['العربية', 'العربية · 阿拉伯语'],
      ['Nederlands', 'Nederlands · 荷兰语'],
      ['Polski', 'Polski · 波兰语'],
      ['Svenska', 'Svenska · 瑞典语'],
      ['Bahasa Melayu', 'Bahasa Melayu · 马来语'],
      ['Filipino', 'Filipino · 菲律宾语'],
      ['हिन्दी', 'हिन्दी · 印地语'],
      ['__custom__', '自定语言…'],
    ]

    async function api(path, options) {
      const response = await fetch(API + path, {
        method: options?.method ?? 'GET',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
        body: options?.body ? JSON.stringify(options.body) : undefined,
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) throw new Error((data && data.error) || 'HTTP ' + response.status)
      return data
    }

    function imageUrl(relPath) {
      return API + '/image/' + encodeURIComponent(relPath)
    }

    const CSS = [
      '.ecs-root{display:flex;flex-direction:column;height:100%;overflow:hidden;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-base);font-size:13px}',
      '.ecs-head{display:flex;align-items:center;gap:12px;padding:12px 18px;border-bottom:1px solid var(--dsw-alias-border-l1)}',
      '.ecs-title{font-size:16px;font-weight:600}',
      '.ecs-tabs{display:flex;gap:4px;margin-left:auto;flex-wrap:wrap}',
      '.ecs-tab{padding:6px 12px;border-radius:6px;border:1px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;font-size:13px}',
      '.ecs-tab.on{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-border-l1)}',
      '.ecs-body{display:flex;flex:1;min-height:0;overflow:hidden}',
      '.ecs-config{width:420px;min-width:360px;overflow:auto;padding:14px 18px;border-right:1px solid var(--dsw-alias-border-l1)}',
      '.ecs-results{flex:1;min-width:0;overflow:auto;padding:14px 18px}',
      '.ecs-field{margin-bottom:10px}',
      '.ecs-label{display:block;font-size:12px;line-height:16px;color:var(--dsw-alias-label-secondary);margin-bottom:4px}',
      '.ecs-input,.ecs-select{width:100%;box-sizing:border-box;height:36px;padding:0 10px;border-radius:6px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-size:13px;font-family:inherit;line-height:normal;vertical-align:middle;margin:0}',
      '.ecs-select{padding-right:6px;cursor:pointer}',
      '.ecs-area{width:100%;box-sizing:border-box;padding:8px 10px;border-radius:6px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-size:13px;font-family:inherit;line-height:1.5}',
      '.ecs-area{min-height:84px;resize:vertical}',
      '.ecs-row{display:flex;gap:10px}',
      '.ecs-row>*{flex:1;min-width:0}',
      '.ecs-btn{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;height:36px;padding:0 14px;border-radius:6px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);cursor:pointer;font-size:13px;font-family:inherit;line-height:1;white-space:nowrap;vertical-align:middle}',
      '.ecs-btn.primary{background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-border-l2);color:var(--dsw-alias-label-primary);font-weight:600}',
      '.ecs-btn:disabled{opacity:.55;cursor:default}',
      '.ecs-muted{color:var(--dsw-alias-label-secondary);font-size:12px}',
      '.ecs-err{color:var(--dsw-alias-state-error-primary);white-space:pre-wrap;word-break:break-word;font-size:12px}',
      '.ecs-ok{color:var(--dsw-alias-state-success-primary);font-size:12px}',
      '.ecs-section{border-top:1px solid var(--dsw-alias-border-l1);margin-top:12px;padding-top:10px}',
      '.ecs-section-title{font-weight:600;margin-bottom:8px;font-size:13px}',
      '.ecs-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:12px}',
      '.ecs-card{border:1px solid var(--dsw-alias-border-l1);border-radius:8px;overflow:hidden;background:var(--dsw-alias-bg-layer-1)}',
      '.ecs-card img{display:block;width:100%;height:auto;background:var(--dsw-alias-bg-layer-2)}',
      '.ecs-card-meta{padding:6px 8px;font-size:12px;color:var(--dsw-alias-label-secondary);word-break:break-all}',
      '.ecs-pill{display:inline-block;padding:1px 7px;border-radius:10px;font-size:11px;border:1px solid var(--dsw-alias-border-l2);margin-right:4px}',
      '.ecs-check{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--dsw-alias-label-secondary)}',
      '.ecs-empty{color:var(--dsw-alias-label-secondary);padding:28px 0;text-align:center}',
      '.ecs-progress{height:6px;border-radius:3px;background:var(--dsw-alias-bg-layer-2);overflow:hidden;margin:8px 0}',
      '.ecs-progress>i{display:block;height:100%;background:var(--dsw-alias-brand-primary);transition:width .3s}',
    ].join('\n')

    function Field(props) {
      return h('div', { className: 'ecs-field' },
        props.label ? h('label', { className: 'ecs-label' }, props.label) : null,
        props.children,
        props.hint ? h('div', { className: 'ecs-muted', style: { marginTop: 3 } }, props.hint) : null,
      )
    }

    function modelRouteKey(route) {
      return route && route.provider && route.model ? route.provider + '::' + route.model : ''
    }

    function ModelSettings({ onSaved }) {
      const [data, setData] = React.useState(null)
      const [draft, setDraft] = React.useState({})
      const [error, setError] = React.useState('')
      const [notice, setNotice] = React.useState('')
      const [busy, setBusy] = React.useState(false)
      const [refreshing, setRefreshing] = React.useState(false)

      const adopt = React.useCallback((next) => {
        setData(next)
        const values = {}
        for (const cap of next.capabilities || []) values[cap.id] = modelRouteKey(cap.value)
        setDraft(values)
      }, [])

      const load = React.useCallback(async (refresh) => {
        try {
          const next = await api('/models' + (refresh ? '?refresh=1' : ''))
          adopt(next)
          if (refresh) setNotice('模型列表已刷新')
        } catch (e) {
          setError(String(e.message || e))
        }
      }, [adopt])

      React.useEffect(() => { load(false) }, [load])

      async function save() {
        setError(''); setNotice('')
        if (!data?.capabilities) return
        try {
          setBusy(true)
          const models = {}
          for (const cap of data.capabilities) {
            const raw = String(draft[cap.id] || '')
            const separator = raw.indexOf('::')
            if (separator < 0) throw new Error('请为「' + cap.label + '」选择一个模型。')
            models[cap.id] = { provider: raw.slice(0, separator), model: raw.slice(separator + 2) }
          }
          const next = await api('/models', { method: 'POST', body: { models } })
          adopt(next)
          setNotice('已保存并生效：新任务会使用所选模型，运行中的任务保持原选择。')
          if (onSaved) onSaved()
        } catch (e) {
          setError(String(e.message || e))
        } finally {
          setBusy(false)
        }
      }

      async function refreshModels() {
        setError(''); setNotice(''); setRefreshing(true)
        try { await load(true) } finally { setRefreshing(false) }
      }

      function optionGroups(cap) {
        return cap.options || []
      }

      function hasDraftOption(cap) {
        const raw = draft[cap.id] || ''
        if (!raw) return false
        return optionGroups(cap).some((group) => group.models.some((model) => group.provider + '::' + model.id === raw))
      }

      return h('div', { style: { flex: 1, minHeight: 0, overflow: 'auto', padding: '16px 20px' } },
        h('div', { style: { maxWidth: 880 } },
          h('div', { className: 'ecs-section-title', style: { fontSize: 15 } }, '模型设置'),
          h('div', { className: 'ecs-muted', style: { marginBottom: 14, lineHeight: 1.7 } },
            '按能力选择模型：文本与视觉来自 DSH 模型页已配置的模型，图像来自插件支持的图像模型。保存后新任务立即生效；运行中的任务保持启动时的选择。模型密钥仍在 DSH 凭据或环境变量中配置，本页不保存明文密钥。'),
          !data ? h('div', { className: 'ecs-empty' }, '正在读取可用模型…') : null,
          data?.warnings?.length ? data.warnings.map((warning, index) =>
            h('div', { key: index, className: 'ecs-err', style: { marginBottom: 6 } }, '提示：' + warning)) : null,
          data ? (data.capabilities || []).map((cap) =>
            h('div', { key: cap.id, className: 'ecs-section' },
              h('div', { style: { fontWeight: 600, marginBottom: 2 } }, cap.label),
              h('div', { className: 'ecs-muted', style: { marginBottom: 4 } }, cap.description),
              h('div', { className: 'ecs-muted', style: { marginBottom: 6 } }, '要求：' + cap.requirement),
              h('select', {
                className: 'ecs-select',
                value: draft[cap.id] || '',
                onChange: (e) => { const value = e.target.value; setDraft((prev) => ({ ...prev, [cap.id]: value })); setNotice(''); setError('') },
                'aria-label': cap.label,
              },
                h('option', { value: '' }, '请选择模型'),
                draft[cap.id] && !hasDraftOption(cap)
                  ? h('option', { value: draft[cap.id] }, '当前选择不可用：' + draft[cap.id].replace('::', ' / '))
                  : null,
                optionGroups(cap).map((group) =>
                  h('optgroup', { key: group.provider, label: group.label },
                    group.models.map((model) => {
                      const key = group.provider + '::' + model.id
                      const label = model.name && model.name !== model.id ? model.name + '（' + model.id + '）' : model.id
                      return h('option', { key, value: key, title: model.description || undefined }, label)
                    }),
                  ),
                ),
              ),
              draft[cap.id] && !hasDraftOption(cap)
                ? h('div', { className: 'ecs-err', style: { marginTop: 4 } }, '当前选择的模型已不在可用列表中，请重新选择后再保存。')
                : null,
              cap.id === 'image'
                ? h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 } },
                    optionGroups(cap).map((group) =>
                      h('span', { key: group.provider, className: 'ecs-pill', title: group.credentialKey },
                        group.label + '：' + (group.credentialReady ? '密钥已配置' : '未配置 ' + group.credentialKey)),
                    ),
                  )
                : null,
            ),
          ) : null,
          data ? h('div', { className: 'ecs-muted', style: { marginTop: 12, lineHeight: 1.7 } },
            '提示：视觉能力只列出在 DSH 模型页声明了图片输入的模型；如刚在 DSH 模型页新增模型，请点击「刷新模型列表」。') : null,
          error ? h('div', { className: 'ecs-err', style: { marginTop: 10 } }, error) : null,
          notice ? h('div', { className: 'ecs-ok', style: { marginTop: 10 } }, notice) : null,
          data && !data.editable
            ? h('div', { className: 'ecs-err', style: { marginTop: 8 } }, data.editableIssue || '当前环境不支持在页面保存模型配置。')
            : null,
          h('div', { style: { display: 'flex', gap: 10, marginTop: 14, paddingBottom: 20 } },
            h('button', { className: 'ecs-btn primary', disabled: busy || refreshing || !data || !data.editable, onClick: save }, busy ? '保存中…' : '保存并应用'),
            h('button', { className: 'ecs-btn', disabled: busy || refreshing, onClick: refreshModels }, refreshing ? '刷新中…' : '刷新模型列表'),
          ),
        ),
      )
    }

    function Workbench() {
      const [tab, setTab] = useState('create')
      const [state, setState] = useState(null)
      const [loadError, setLoadError] = useState('')
      const [busy, setBusy] = useState(false)
      const [notice, setNotice] = useState('')
      const [error, setError] = useState('')
      const [task, setTask] = useState(null)
      const pollRef = useRef(null)

      // Generator config
      const [platform, setPlatform] = useState('Amazon')
      const [language, setLanguage] = useState('')
      const [type, setType] = useState('whiteBg')
      const [count, setCount] = useState('1')
      const [productInfo, setProductInfo] = useState('')
      const [imagesText, setImagesText] = useState('')
      const [pointsText, setPointsText] = useState('')
      const [aspectRatio, setAspectRatio] = useState('')
      const [customRatioMode, setCustomRatioMode] = useState(false)
      const [customLanguageMode, setCustomLanguageMode] = useState(false)
      const [customLanguage, setCustomLanguage] = useState('')
      const [area, setArea] = useState('2K')
      const [sizeMode, setSizeMode] = useState('auto')
      const [outWidth, setOutWidth] = useState('1024')
      const [outHeight, setOutHeight] = useState('1024')
      const [ratioLocked, setRatioLocked] = useState(true)
      const [noText, setNoText] = useState(false)
      const [layoutId, setLayoutId] = useState('')
      const [brandColor, setBrandColor] = useState('')
      const [fontStyle, setFontStyle] = useState('')
      const [salesRegion, setSalesRegion] = useState('')
      const [brandPreset, setBrandPreset] = useState('')
      const [sensitiveId, setSensitiveId] = useState('')
      const [replaceId, setReplaceId] = useState('')
      const [widthLabel, setWidthLabel] = useState('')
      const [heightLabel, setHeightLabel] = useState('')
      const [chartTitle, setChartTitle] = useState('')
      const [moduleCount, setModuleCount] = useState('4')
      const [aPlusPreset, setAPlusPreset] = useState('pro')
      const [aPlusWidth, setAPlusWidth] = useState('1200')
      const [aPlusHeight, setAPlusHeight] = useState('628')
      const [linkUrl, setLinkUrl] = useState('')
      const [linkInfo, setLinkInfo] = useState(null)
      const [combo, setCombo] = useState({ whiteBg: 1, sellPoint: 3, scene: 2, closeUp: 1, closeUpWhite: 0, sizeChart: 0, detail: 0, aPlus: 0 })
      const [comboBusy, setComboBusy] = useState(false)
      const [platformName, setPlatformName] = useState('')
      const [brandCustomSettings, setBrandCustomSettings] = useState('')
      const [categoryChoice, setCategoryChoice] = useState('')
      const [busyPlan, setBusyPlan] = useState(false)
      const [busyMat, setBusyMat] = useState(false)

      // Brand library editor
      const [brandName, setBrandName] = useState('')
      const [brandColorsText, setBrandColorsText] = useState('')
      // Word editor
      const [wordId, setWordId] = useState('')
      const [wordName, setWordName] = useState('')
      const [wordType, setWordType] = useState('sensitive')
      const [wordWords, setWordWords] = useState('')
      const [wordPairs, setWordPairs] = useState('')
      // Materials
      const [matKind, setMatKind] = useState('point')
      const [matName, setMatName] = useState('')
      const [matImage, setMatImage] = useState('')
      // History filter
      const [histPlatform, setHistPlatform] = useState('')
      const [expandedHistory, setExpandedHistory] = useState(null)
      const [previewImage, setPreviewImage] = useState(null)

      const refresh = useCallback(async () => {
        try {
          const data = await api('/state')
          setState(data)
          setLoadError('')
        } catch (e) {
          setLoadError(String(e.message || e))
        }
      }, [])

      useEffect(() => { refresh() }, [refresh])
      useEffect(() => () => { if (pollRef.current) clearInterval(pollRef.current) }, [])

      const platformInfo = state?.platforms?.find((p) => p.key === platform)

      const startPolling = useCallback((taskId) => {
        if (pollRef.current) clearInterval(pollRef.current)
        const tick = async () => {
          try {
            const t = await api('/task?id=' + encodeURIComponent(taskId))
            setTask(t)
            if (t.status === 'completed' || t.status === 'partial' || t.status === 'failed') {
              clearInterval(pollRef.current)
              pollRef.current = null
              refresh()
            }
          } catch (e) {
            setError(String(e.message || e))
          }
        }
        tick()
        pollRef.current = setInterval(tick, 3000)
      }, [refresh])

      function effectiveRatio() {
        const r = (aspectRatio || platformInfo?.mainRatio || '1:1').trim()
        return /^\d+\s*:\s*\d+$/.test(r) ? r : '1:1'
      }
      function linkedDim(value, ratioText, lockWidth) {
        const match = /^(\d+)\s*:\s*(\d+)$/.exec(String(ratioText || '').trim())
        const rw = match ? Number(match[1]) : 1
        const rh = match ? Number(match[2]) : 1
        const n = Number(value)
        if (!Number.isFinite(n) || n <= 0) return ''
        return String(Math.max(1, Math.round(lockWidth ? (n * rh) / rw : (n * rw) / rh)))
      }
      function onWidthChange(v) {
        setOutWidth(v)
        if (ratioLocked) setOutHeight(linkedDim(v, effectiveRatio(), true))
      }
      function onHeightChange(v) {
        setOutHeight(v)
        if (ratioLocked) setOutWidth(linkedDim(v, effectiveRatio(), false))
      }
      function toggleLock() {
        const next = !ratioLocked
        setRatioLocked(next)
        if (next) setOutHeight(linkedDim(outWidth, effectiveRatio(), true))
      }
      function restoreAuto() {
        setSizeMode('auto')
        setAspectRatio('')
        setCustomRatioMode(false)
        setArea('2K')
      }

      function chosenLanguage() {
        return customLanguageMode ? customLanguage.trim() : language
      }

      function onPlatformChange(next) {
        const info = (state?.platforms || []).find((p) => p.key === next)
        setPlatform(next)
        setLanguage(''); setCustomLanguageMode(false); setCategoryChoice('')
        setAspectRatio(''); setCustomRatioMode(false); setSizeMode('auto')
        if (info?.types) {
          if (!info.types.includes(type)) setType(info.types[0] || 'whiteBg')
          const nextCombo = { ...combo }
          for (const k of Object.keys(nextCombo)) { if (!info.types.includes(k)) nextCombo[k] = 0 }
          setCombo(nextCombo)
        }
      }

      async function onGenerate() {
        setError(''); setNotice(''); setBusy(true)
        try {
          const images = imagesText.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
          if (!images.length) throw new Error('请先填写商品图路径或 URL（每行一个）。')
          if (sizeMode !== 'custom' && aspectRatio.trim()) {
            const rm = /^(\d+)\s*:\s*(\d+)$/.exec(aspectRatio.trim())
            if (!rm) throw new Error('自定比例格式需为「宽:高」，例如 5:7。')
            const rr = Math.max(Number(rm[1]), Number(rm[2])) / Math.min(Number(rm[1]), Number(rm[2]))
            if (rr > 3) throw new Error('生成比例需在 1:3–3:1 之间。')
          }
          const body = {
            images, type, platform, platformName: platformName || undefined, language: chosenLanguage() || undefined,
            category: categoryChoice || undefined, productInfo, count: Number(count) || 1,
            ...(sizeMode === 'custom' ? { size: String(outWidth).trim() + 'x' + String(outHeight).trim() } : { aspectRatio: aspectRatio || undefined, area }),
            noText, layoutMaterialId: layoutId || undefined,
            sensitiveLibraryId: sensitiveId || undefined,
            replaceLibraryId: replaceId || undefined,
            brandPreset: brandPreset || undefined,
            brand: {
              brandColor: brandColor ? brandColor.split(/[,\s]+/).filter(Boolean) : undefined,
              fontStyle: fontStyle || undefined,
              salesRegion: salesRegion || undefined,
              customSettings: brandCustomSettings || undefined,
            },
          }
          if (type === 'sellPoint') {
            const pts = pointsText.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
            if (pts.length) body.points = pts
          }
          if (type === 'sizeChart') {
            if (widthLabel) body.widthLabel = widthLabel
            if (heightLabel) body.heightLabel = heightLabel
            if (chartTitle) body.title = chartTitle
          }
          if (type === 'aPlus') {
            body.moduleCount = Number(moduleCount) || 4
            body.aPlusPreset = aPlusPreset
            if (aPlusPreset === 'custom') { body.aPlusWidth = Number(aPlusWidth); body.aPlusHeight = Number(aPlusHeight) }
          }
          const result = await api('/generate', { method: 'POST', body })
          setNotice('任务已创建：' + result.taskId + '（' + result.itemCount + ' 张）· 平台 ' + result.platform + ' · 语言 ' + result.language + (result.estimate ? ' · 参考费用约 ¥' + result.estimate.cny.toFixed(2) : ''))
          startPolling(result.taskId)
        } catch (e) {
          setError(String(e.message || e))
        } finally {
          setBusy(false)
        }
      }

      async function onUploadFiles(fileList) {
        setError(''); setNotice('')
        try {
          const files = Array.from(fileList || [])
          if (!files.length) return
          const uploaded = []
          for (const file of files) {
            if (file.size > 10 * 1024 * 1024) throw new Error('单张图片需 ≤10MB：' + file.name)
            const dataUrl = await new Promise((resolve, reject) => {
              const reader = new FileReader()
              reader.onload = () => resolve(String(reader.result))
              reader.onerror = () => reject(new Error('读取文件失败：' + file.name))
              reader.readAsDataURL(file)
            })
            const r = await api('/upload', { method: 'POST', body: { name: file.name, dataUrl } })
            uploaded.push(r.path)
          }
          setImagesText((prev) => [...prev.split(/\r?\n/).map((s) => s.trim()).filter(Boolean), ...uploaded].join('\n'))
          setNotice('已上传 ' + uploaded.length + ' 张商品图')
        } catch (e) { setError(String(e.message || e)) }
      }

      async function onParseLink() {
        setError(''); setLinkInfo(null)
        try {
          const r = await api('/link', { method: 'POST', body: { url: linkUrl } })
          setLinkInfo(r)
          if (r.ok) {
            if (r.images?.length) setImagesText(r.images.join('\n'))
            if (r.title && !productInfo) setProductInfo([r.title, r.description, ...(r.bullets || [])].filter(Boolean).join('\n'))
          }
        } catch (e) { setError(String(e.message || e)) }
      }

      async function onExtractPoints() {
        setError(''); setNotice(''); setBusyPlan(true)
        try {
          if (!productInfo.trim()) throw new Error('请先填写商品信息，再提取卖点。')
          const r = await api('/plan', { method: 'POST', body: { productInfo, maxPoints: 8 } })
          setPointsText((r.points || []).map((p) => p.title).join('\n'))
          setNotice('已提取 ' + (r.points || []).length + ' 条卖点，可继续编辑')
        } catch (e) { setError(String(e.message || e)) }
        finally { setBusyPlan(false) }
      }

      async function onPickMaterialFile(file) {
        if (!file) return
        setError(''); setNotice(''); setBusyMat(true)
        try {
          if (file.size > 10 * 1024 * 1024) throw new Error('排版参考图需 ≤10MB。')
          const dataUrl = await new Promise((resolve, reject) => {
            const reader = new FileReader()
            reader.onload = () => resolve(String(reader.result))
            reader.onerror = () => reject(new Error('读取文件失败'))
            reader.readAsDataURL(file)
          })
          const r = await api('/material', { method: 'POST', body: { action: 'upload', kind: matKind, name: matName || file.name.replace(/\.[^.]+$/, ''), dataUrl } })
          setState((prev) => ({ ...prev, materials: r.materials }))
          setNotice(r.analysisStatus === 'READY' ? '排版素材已上传并提取排版词' : ('排版素材已保存；排版词提取未完成：' + (r.note || '')))
          setMatName('')
        } catch (e) { setError(String(e.message || e)) }
        finally { setBusyMat(false) }
      }

      async function onDeleteMaterial(id) {
        setError(''); setNotice('')
        try {
          const r = await api('/material', { method: 'POST', body: { action: 'delete', id } })
          setState((prev) => ({ ...prev, materials: r.materials }))
        } catch (e) { setError(String(e.message || e)) }
      }

      async function onSaveBrand() {
        setError(''); setNotice('')
        try {
          await api('/brand', { method: 'POST', body: {
            action: 'save', name: brandName || '未命名品牌',
            brandColor: brandColorsText.split(/[,\s]+/).filter(Boolean),
            fontStyle, salesRegion, customSettings: brandCustomSettings || undefined,
          } })
          setNotice('品牌已保存')
          await refresh()
        } catch (e) { setError(String(e.message || e)) }
      }

      async function onDeleteBrand(name) {
        try { await api('/brand', { method: 'POST', body: { action: 'delete', name } }); await refresh() }
        catch (e) { setError(String(e.message || e)) }
      }

      async function onSaveWords() {
        setError(''); setNotice('')
        try {
          const pairs = wordPairs.split(/\r?\n/).map((line) => {
            const [from, to] = line.split('=>').map((s) => s.trim())
            return { from, to }
          }).filter((p) => p.from && p.to)
          await api('/words', { method: 'POST', body: {
            action: 'save', id: wordId || ('lib-' + Date.now().toString(36)), name: wordName || wordId,
            type: wordType,
            words: wordWords.split(/[\n,，]+/).map((s) => s.trim()).filter(Boolean),
            pairs,
          } })
          setNotice('词库已保存')
          await refresh()
        } catch (e) { setError(String(e.message || e)) }
      }

      async function onDeleteWords(id) {
        try { await api('/words', { method: 'POST', body: { action: 'delete', id } }); await refresh() }
        catch (e) { setError(String(e.message || e)) }
      }

      async function onDownload(taskId) {
        setError(''); setNotice('正在打包下载…')
        try {
          const response = await fetch(API + '/zip?taskId=' + encodeURIComponent(taskId), { credentials: 'same-origin', cache: 'no-store' })
          if (!response.ok) {
            let message = 'HTTP ' + response.status
            try { const data = await response.json(); if (data && data.error) message = data.error } catch {}
            throw new Error(message)
          }
          const blob = await response.blob()
          const url = URL.createObjectURL(blob)
          const link = document.createElement('a')
          link.href = url
          link.download = 'ecom-suite-' + taskId + '.zip'
          document.body.appendChild(link)
          link.click()
          link.remove()
          setTimeout(() => URL.revokeObjectURL(url), 2000)
          const platformKey = (task && task.id === taskId ? task.platform : null) || ((state?.history || []).find((h) => h.taskId === taskId) || {}).platform
          const platformNotice = (state?.platforms || []).find((p) => p.key === platformKey)?.downloadNotice
          let validationNote = ''
          try {
            const reportResponse = await fetch(API + '/validate?taskId=' + encodeURIComponent(taskId), { credentials: 'same-origin', cache: 'no-store' })
            if (reportResponse.ok) {
              const report = await reportResponse.json()
              if (report.errors && report.errors.length) {
                setError('平台规范校验未通过：' + report.errors.slice(0, 4).join('；') + (report.errors.length > 4 ? ' 等' : '') + '。文件已下载，请调整参数后重新生成。')
              } else {
                const bits = []
                if (report.warnings && report.warnings.length) bits.push('规范提示：' + report.warnings.slice(0, 3).join('；'))
                if (report.manualChecks && report.manualChecks.length) bits.push('人工核查：' + report.manualChecks.join('、'))
                validationNote = bits.length ? ' · ' + bits.join(' · ') : ' · 平台尺寸/比例校验通过'
              }
            }
          } catch {}
          setNotice('已开始下载 ecom-suite-' + taskId + '.zip（' + blob.size + ' 字节）' + (platformNotice ? ' · 平台提示：' + platformNotice : '') + validationNote)
        } catch (e) { setError('下载失败：' + String(e.message || e)); setNotice('') }
      }

      async function onDeleteHistory(taskId) {
        setError(''); setNotice('')
        try {
          await api('/history', { method: 'POST', body: { action: 'delete', taskId } })
          if (expandedHistory === taskId) setExpandedHistory(null)
          if (previewImage && previewImage.taskId === taskId) setPreviewImage(null)
          setNotice('已删除历史记录 ' + taskId)
          await refresh()
        } catch (e) { setError(String(e.message || e)); setNotice('') }
      }

      function currentAreaBucket() {
        if (sizeMode === 'custom') {
          const m = /^(\d+)x(\d+)$/.exec(String(outWidth).trim() + 'x' + String(outHeight).trim())
          if (!m) return '2K'
          const a = Number(m[1]) * Number(m[2])
          return a <= 1500000 ? '1K' : a <= 4500000 ? '2K' : '4K'
        }
        return area
      }
      function estimatedCostText() {
        const models = state?.pricing?.models
        if (!models) return ''
        const model = state.settings?.imageModel
        const table = models[model]
        if (!table) return '当前模型无官方参考价'
        const refCount = imagesText.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).length || 1
        const tier = refCount >= 2 ? table.edit3 : table.edit1
        let paid = 0
        if (type === 'sellPoint') {
          const pts = pointsText.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).length
          paid = pts > 0 ? pts : 0
        } else if (type === 'aPlus') {
          paid = Math.min(8, Math.max(1, Number(moduleCount) || 4))
        } else if (type === 'sizeChart') {
          paid = 1
        } else {
          paid = Number(count) || 1
        }
        if (!paid) return '参考费用：提取卖点后估算'
        const bucket = type === 'aPlus' || type === 'sizeChart' ? '2K' : currentAreaBucket()
        const unit = tier[bucket]
        if (!Number.isFinite(unit)) return ''
        return '参考费用约 ¥' + (unit * paid).toFixed(2) + '（' + model + ' · ' + paid + ' 张 × ¥' + unit + ' · 官方参考价，实际按 token 计费）'
      }

      const COMBO_KINDS = ['whiteBg', 'sellPoint', 'scene', 'closeUp', 'closeUpWhite', 'sizeChart', 'detail', 'aPlus']
      function comboLabel(kind) {
        const found = TYPES.find((t) => t.key === kind)
        return found ? found.label : kind
      }
      function estimatedComboCostText() {
        const models = state?.pricing?.models
        if (!models) return ''
        const model = state.settings?.imageModel
        const table = models[model]
        if (!table) return '当前模型无官方参考价'
        const refCount = imagesText.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).length || 1
        const tier = refCount >= 2 ? table.edit3 : table.edit1
        const mainBucket = currentAreaBucket()
        let mainPaid = 0
        let specialPaid = 0
        for (const kind of ['whiteBg', 'sellPoint', 'scene', 'closeUp', 'closeUpWhite', 'detail']) mainPaid += Number(combo[kind]) || 0
        specialPaid += (Number(combo.sizeChart) > 0 ? 1 : 0) + (Number(combo.aPlus) || 0)
        const total = mainPaid * tier[mainBucket] + specialPaid * tier['2K']
        if (!mainPaid && !specialPaid) return '请设置至少一种类型张数'
        return '组合预计 ' + (mainPaid + specialPaid) + ' 次生图 · 参考费用约 ¥' + total.toFixed(2) + '（官方参考价，实际按 token 计费）'
      }
      async function onGenerateCombo() {
        setError(''); setNotice(''); setComboBusy(true)
        try {
          const images = imagesText.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
          if (!images.length) throw new Error('请先上传或填写商品图路径/URL（每行一个）。')
          const body = {
            images, type: 'combo', types: combo, platform, platformName: platformName || undefined, language: chosenLanguage() || undefined,
            category: categoryChoice || undefined, productInfo, noText, layoutMaterialId: layoutId || undefined,
            sensitiveLibraryId: sensitiveId || undefined, replaceLibraryId: replaceId || undefined,
            brandPreset: brandPreset || undefined,
            brand: {
              brandColor: brandColor ? brandColor.split(/[,\s]+/).filter(Boolean) : undefined,
              fontStyle: fontStyle || undefined, salesRegion: salesRegion || undefined,
              customSettings: brandCustomSettings || undefined,
            },
            area, widthLabel: widthLabel || undefined, heightLabel: heightLabel || undefined, title: chartTitle || undefined,
            moduleCount: Number(combo.aPlus) || 0, aPlusPreset, brandColor: brandColor || undefined,
          }
          const pts = pointsText.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
          if (pts.length) body.points = pts
          if (sizeMode === 'custom') {
            delete body.area
            body.size = String(outWidth).trim() + 'x' + String(outHeight).trim()
          } else if (aspectRatio.trim()) {
            body.aspectRatio = aspectRatio.trim()
          }
          if (aPlusPreset === 'custom') { body.aPlusWidth = Number(aPlusWidth); body.aPlusHeight = Number(aPlusHeight) }
          const result = await api('/generate', { method: 'POST', body })
          setNotice('组合任务已创建：' + result.taskId + '（' + result.itemCount + ' 张）· 平台 ' + result.platform + ' · 语言 ' + result.language + (result.estimate ? ' · 参考费用约 ¥' + result.estimate.cny.toFixed(2) : '') + (result.notes && result.notes.length ? ' · 提示：' + result.notes.join('；') : ''))
          startPolling(result.taskId)
        } catch (e) { setError(String(e.message || e)) }
        finally { setComboBusy(false) }
      }

      function estimatedCount() {
        if (type === 'sellPoint') {
          const pts = pointsText.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).length
          return pts > 0 ? '预计 ' + pts + ' 张（每卖点一张）' : '自动提取卖点后按条数生成'
        }
        if (type === 'aPlus') {
          const modules = Math.min(8, Math.max(1, Number(moduleCount) || 4))
          const variants = aPlusPreset === 'pro' ? 2 : 1
          return '预计 ' + modules + ' 模块；每模块 ' + variants + ' 张成品 + 1 张底图'
        }
        if (type === 'sizeChart') return '预计 1 张底图 + 1 张标注成品'
        if (type === 'detail') return '预计 ' + (Number(count) || 1) + ' 张底图 + ' + (Number(count) || 1) + ' 张成品'
        return '预计 ' + (Number(count) || 1) + ' 张'
      }

      function renderCreate() {
        return h('div', { className: 'ecs-body' },
          h('div', { className: 'ecs-config' },
            h('div', { className: 'ecs-section-title' }, '商品素材'),
            h(Field, { label: '商品链接解析（可选）', hint: '支持 Amazon / TikTok Shop / Shopee / Etsy，解析后自动填入图片与商品信息' },
              h('div', { className: 'ecs-row' },
                h('input', { className: 'ecs-input', placeholder: '粘贴商品链接…', value: linkUrl, onChange: (e) => setLinkUrl(e.target.value) }),
                h('button', { className: 'ecs-btn', style: { flex: '0 0 auto' }, onClick: onParseLink }, '解析'),
              ),
              linkInfo ? h('div', linkInfo.ok ? 'ecs-ok' : 'ecs-err', { style: { marginTop: 4 } },
                linkInfo.ok ? ('✓ ' + linkInfo.platform + '：' + (linkInfo.title || '') + ' · ' + (linkInfo.images?.length || 0) + ' 张图') : ('解析失败：' + (linkInfo.reason || ''))) : null,
            ),
            h(Field, { label: '商品图（本地上传，或直接填写路径 / URL，每行一个，1–16 张）', hint: '相对路径以工作台 workspace 目录为基准；也可填绝对路径或 https 链接' },
              h('div', { style: { display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6 } },
                h('label', { className: 'ecs-btn', style: { cursor: 'pointer' } },
                  '从本地上传图片',
                  h('input', {
                    type: 'file', accept: 'image/jpeg,image/png,image/webp', multiple: true,
                    style: { display: 'none' },
                    onChange: (e) => onUploadFiles(e.target.files),
                  }),
                ),
                h('span', { className: 'ecs-muted' }, 'jpg / png / webp，单张 ≤10MB'),
              ),
              h('textarea', { className: 'ecs-area', value: imagesText, onChange: (e) => setImagesText(e.target.value), placeholder: '例如：inputs/xxxx.jpg 或 https://…' }),
            ),
            h(Field, { label: '商品信息（名称、卖点、材质、用法、尺寸等，≤2500 字）' },
              h('textarea', { className: 'ecs-area', value: productInfo, onChange: (e) => setProductInfo(e.target.value) }),
            ),

            h('div', { className: 'ecs-section' }),
            h('div', { className: 'ecs-section-title' }, '平台与语言'),
            h('div', { className: 'ecs-row' },
              h(Field, { label: '目标平台' },
                h('select', { className: 'ecs-select', value: platform, onChange: (e) => onPlatformChange(e.target.value) },
                  (state?.platforms || []).map((p) => h('option', { key: p.key, value: p.key }, p.label)),
                ),
              ),
              h(Field, { label: '生成语言' },
                h('select', {
                  className: 'ecs-select',
                  value: customLanguageMode ? '__custom__' : language,
                  onChange: (e) => {
                    const v = e.target.value
                    if (v === '__custom__') setCustomLanguageMode(true)
                    else { setCustomLanguageMode(false); setLanguage(v) }
                  },
                },
                  LANGUAGE_OPTIONS.map(([value, label]) => h('option', { key: value, value }, value === '' ? label + '（' + ((platformInfo && platformInfo.defaultLanguage) || 'English') + '）' : label)),
                ),
                customLanguageMode ? h('input', {
                  className: 'ecs-input', style: { marginTop: 6 }, value: customLanguage,
                  placeholder: '输入语言，如 ภาษาไทย', onChange: (e) => setCustomLanguage(e.target.value),
                }) : null,
              ),
            ),
            platformInfo ? h('div', { className: 'ecs-card', style: { padding: 10, marginBottom: 10 } },
              h('div', { style: { fontWeight: 600, marginBottom: 4 } }, '平台规范与风格 · ' + (platformInfo.labelZh || platformInfo.label)),
              h('div', { className: 'ecs-muted' }, '默认语言 ' + platformInfo.defaultLanguage + ' · 主图画布 ' + platformInfo.mainRatio + ' · 可选比例 ' + (platformInfo.allowedRatios || [platformInfo.mainRatio]).join('/') + ' · ' + (platformInfo.aPlus ? '支持 A+' : '主副图 + 详情图')),
              platformInfo.mainImage ? h('div', { className: 'ecs-muted', style: { marginTop: 4 } }, '主图规范：' + [
                platformInfo.mainImage.minWidth ? ('最小 ' + platformInfo.mainImage.minWidth + '×' + platformInfo.mainImage.minHeight + 'px') : null,
                platformInfo.mainImage.recommendedWidth ? ('推荐 ' + platformInfo.mainImage.recommendedWidth + '×' + platformInfo.mainImage.recommendedHeight + 'px') : null,
                platformInfo.mainImage.maxBytes ? ('≤' + (platformInfo.mainImage.maxBytes / 1048576).toFixed(0) + 'MB') : null,
                platformInfo.mainImage.background ? ('背景 ' + platformInfo.mainImage.background) : null,
                platformInfo.mainImage.subjectFillMin ? ('主体≥' + Math.round(platformInfo.mainImage.subjectFillMin * 100) + '%') : null,
                platformInfo.mainImage.textAllowed === false ? '主图禁文字/水印' : null,
                '来源等级 ' + platformInfo.mainImage.confidence,
              ].filter(Boolean).join(' · ')) : null,
              platformInfo.style ? h('div', { className: 'ecs-muted', style: { marginTop: 4 } }, '风格预设：' + platformInfo.style.name + ' · ' + (platformInfo.style.keywords || []).join('、')) : null,
              platformInfo.notes && platformInfo.notes.length ? h('div', { className: 'ecs-muted', style: { marginTop: 4, opacity: .85 } }, '说明：' + platformInfo.notes.join(' ')) : null,
            ) : null,
            platform === 'Other' ? h(Field, { label: '自定义平台名称' },
              h('input', { className: 'ecs-input', value: platformName, placeholder: '如 Shopify / 独立站', onChange: (e) => setPlatformName(e.target.value) }),
            ) : null,
            h(Field, { label: '商品类目' },
              h('select', { className: 'ecs-select', value: categoryChoice, onChange: (e) => setCategoryChoice(e.target.value) },
                h('option', { value: '' }, '选择一级类目（可选）'),
                ((platformInfo && platformInfo.categories) || []).map((c) => h('option', { key: c.value, value: c.value }, c.label)),
              ),
            ),

            h('div', { className: 'ecs-section' }),
            h('div', { className: 'ecs-section-title' }, '生成内容'),
            h('div', { className: 'ecs-card', style: { padding: 10, marginBottom: 12 } },
              h('div', { className: 'ecs-section-title', style: { marginBottom: 4 } }, '组合套图（多类型一次生成）'),
              h('div', { className: 'ecs-muted', style: { marginBottom: 6 } }, '设置各类张数（0 = 不生成）；卖点/详情标题自动从商品信息提取'),
              h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 12px', marginBottom: 8 } },
                COMBO_KINDS.filter((kind) => !platformInfo || (platformInfo.types || []).includes(kind)).map((kind) => h('div', { key: kind, style: { display: 'flex', alignItems: 'center', gap: 8 } },
                  h('span', { style: { flex: 1, fontSize: 12 } }, comboLabel(kind)),
                  h('input', {
                    type: 'number', min: 0, max: kind === 'aPlus' ? 8 : 12, className: 'ecs-input', style: { width: 64, flex: '0 0 auto' },
                    value: combo[kind],
                    onChange: (e) => setCombo({ ...combo, [kind]: Math.max(0, Math.min(kind === 'aPlus' ? 8 : 12, Number(e.target.value) || 0)) }),
                  }),
                )),
              ),
              h('button', { className: 'ecs-btn primary', disabled: comboBusy, onClick: onGenerateCombo, style: { width: '100%' } }, comboBusy ? '提交中…' : '一键生成组合套图'),
              h('div', { className: 'ecs-muted', style: { marginTop: 4 } }, estimatedComboCostText()),
              h('div', { className: 'ecs-muted', style: { marginTop: 2 } }, '组合套图使用上方选定的平台、语言、品牌、比例/尺寸与无字模式；A+ 规格取下方设置'),
            ),
            h('div', { className: 'ecs-section-title' }, '单类型生成'),
            h('div', { className: 'ecs-row' },
              h(Field, { label: '图片类型' },
                h('select', { className: 'ecs-select', value: type, onChange: (e) => setType(e.target.value) },
                  TYPES.filter((t) => !platformInfo || (platformInfo.types || []).includes(t.key)).map((t) => h('option', { key: t.key, value: t.key }, t.label)),
                ),
              ),
              type !== 'sellPoint' && type !== 'aPlus' && type !== 'sizeChart'
                ? h(Field, { label: '张数（1–12）' }, h('input', { className: 'ecs-input', type: 'number', min: 1, max: 12, value: count, onChange: (e) => setCount(e.target.value) }))
                : null,
            ),
            type === 'sellPoint' ? h(Field, { label: '卖点标题（每行一个；留空则由 LLM 从商品信息自动提取）' },
              h('div', { style: { marginBottom: 6 } },
                h('button', { className: 'ecs-btn', disabled: busyPlan, onClick: onExtractPoints }, busyPlan ? '提取中…' : 'AI 提取卖点'),
              ),
              h('textarea', { className: 'ecs-area', value: pointsText, onChange: (e) => setPointsText(e.target.value) }),
            ) : null,
            type === 'sizeChart' ? h('div', null,
              h(Field, { label: '宽标注（如 W 5.5 in / 14 cm）' }, h('input', { className: 'ecs-input', value: widthLabel, onChange: (e) => setWidthLabel(e.target.value) })),
              h(Field, { label: '高标注（如 H 23.4 in / 59.5 cm）' }, h('input', { className: 'ecs-input', value: heightLabel, onChange: (e) => setHeightLabel(e.target.value) })),
              h(Field, { label: '尺寸图标题' }, h('input', { className: 'ecs-input', value: chartTitle, placeholder: 'DIMENSIONS', onChange: (e) => setChartTitle(e.target.value) })),
            ) : null,
            type === 'aPlus' ? h('div', null,
              h('div', { className: 'ecs-row' },
                h(Field, { label: '模块数（1–8）' }, h('input', { className: 'ecs-input', type: 'number', min: 1, max: 8, value: moduleCount, onChange: (e) => setModuleCount(e.target.value) })),
                h(Field, { label: 'A+ 规格' },
                  h('select', { className: 'ecs-select', value: aPlusPreset, onChange: (e) => setAPlusPreset(e.target.value) },
                    h('option', { value: 'standard' }, '普通 A+ 970×600'),
                    h('option', { value: 'pro' }, '高级 A+ 1464×600 + 手机 600×450'),
                    h('option', { value: 'phone' }, '手机 A+ 600×450'),
                    h('option', { value: 'custom' }, '自定义尺寸'),
                  ),
                ),
              ),
              aPlusPreset === 'custom' ? h('div', { className: 'ecs-row' },
                h(Field, { label: '宽 600–4096' }, h('input', { className: 'ecs-input', type: 'number', value: aPlusWidth, onChange: (e) => setAPlusWidth(e.target.value) })),
                h(Field, { label: '高 600–4096' }, h('input', { className: 'ecs-input', type: 'number', value: aPlusHeight, onChange: (e) => setAPlusHeight(e.target.value) })),
              ) : null,
            ) : null,
            h('div', { className: 'ecs-row' },
              h(Field, { label: '生成比例' },
                h('select', {
                  className: 'ecs-select',
                  value: customRatioMode ? '__custom__' : aspectRatio,
                  onChange: (e) => {
                    const v = e.target.value
                    if (v === '__custom__') {
                      setCustomRatioMode(true)
                      if (!aspectRatio || !/^\d+\s*:\s*\d+$/.test(aspectRatio.trim())) setAspectRatio(customRatioMode ? aspectRatio : '')
                    } else {
                      setCustomRatioMode(false)
                      setAspectRatio(v)
                      if (v) setArea(area)
                    }
                  },
                },
                  [
                    ['', '跟随平台默认（' + ((platformInfo && platformInfo.mainRatio) || '1:1') + '）'],
                    ...RATIO_PRESETS.filter(([value]) => value && value !== '__custom__').filter(([value]) => !platformInfo || !platformInfo.allowedRatios || platformInfo.allowedRatios.includes(value)),
                    ...((platformInfo && platformInfo.allowedRatios) || []).filter((r) => !RATIO_PRESETS.some(([value]) => value === r)).map((r) => [r, r]),
                    ['__custom__', '自定比例…'],
                  ].map(([value, label]) => h('option', { key: value, value }, label)),
                ),
                customRatioMode ? h('input', {
                  className: 'ecs-input', style: { marginTop: 6 }, value: aspectRatio,
                  placeholder: '自定比例，如 5:7', onChange: (e) => setAspectRatio(e.target.value),
                }) : null,
              ),
              h(Field, { label: '分辨率档' },
                h('select', { className: 'ecs-select', value: area, onChange: (e) => setArea(e.target.value) },
                  h('option', { value: '1K' }, '1K'), h('option', { value: '2K' }, '2K'), h('option', { value: '4K' }, '4K'),
                ),
              ),
            ),
            h('div', { className: 'ecs-row', style: { alignItems: 'flex-end', marginBottom: 8 } },
              h('div', { style: { flex: 1 } },
                h('label', { className: 'ecs-label' }, '输出尺寸设置'),
                h('select', { className: 'ecs-select', value: sizeMode, onChange: (e) => setSizeMode(e.target.value) },
                  h('option', { value: 'auto' }, '自动（按上方比例 + 分辨率档）'),
                  h('option', { value: 'custom' }, '自定像素（指定宽高）'),
                ),
              ),
              sizeMode === 'custom' ? h('button', { className: 'ecs-btn', style: { flex: '0 0 auto' }, onClick: restoreAuto }, '恢复自动') : null,
            ),
            sizeMode === 'custom' ? h('div', { style: { marginBottom: 10 } },
              h('div', { className: 'ecs-row' },
                h(Field, { label: '宽度 px' }, h('input', { className: 'ecs-input', type: 'number', min: 16, value: outWidth, onChange: (e) => onWidthChange(e.target.value) })),
                h('div', { style: { flex: '0 0 auto', display: 'flex', alignItems: 'flex-end' } },
                  h('button', { className: 'ecs-btn', onClick: toggleLock, title: '锁定或解开宽高比例联动' }, ratioLocked ? '🔒 比例已锁定' : '🔓 比例已解锁'),
                ),
                h(Field, { label: '高度 px' }, h('input', { className: 'ecs-input', type: 'number', min: 16, value: outHeight, onChange: (e) => onHeightChange(e.target.value) })),
              ),
              h('div', { className: 'ecs-muted' }, '面积 655,360–20,000,000 px；宽高比 1:3–3:1；锁定比例取自「生成比例」（空则按平台默认 ' + (platformInfo?.mainRatio || '1:1') + '）'),
            ) : null,
            h('label', { className: 'ecs-check' }, h('input', { type: 'checkbox', checked: noText, onChange: (e) => setNoText(e.target.checked) }), '无字模式（版式不含文字）'),

            h('div', { className: 'ecs-section' }),
            h('div', { className: 'ecs-section-title' }, '品牌基因与合规（可选）'),
            h('div', { className: 'ecs-row' },
              h(Field, { label: '品牌主色（如 #E4581B,#7b7a65）' }, h('input', { className: 'ecs-input', value: brandColor, onChange: (e) => setBrandColor(e.target.value) })),
              h(Field, { label: '品牌预设' },
                h('select', { className: 'ecs-select', value: brandPreset, onChange: (e) => setBrandPreset(e.target.value) },
                  h('option', { value: '' }, '不使用预设'),
                  (state?.brands || []).map((b) => h('option', { key: b.name, value: b.name }, b.name)),
                ),
              ),
            ),
            h('div', { className: 'ecs-row' },
              h(Field, { label: '字体风格' }, h('input', { className: 'ecs-input', value: fontStyle, placeholder: '优雅衬线体', onChange: (e) => setFontStyle(e.target.value) })),
              h(Field, { label: '销售地区' }, h('input', { className: 'ecs-input', value: salesRegion, placeholder: '如 俄罗斯', onChange: (e) => setSalesRegion(e.target.value) })),
            ),
            h(Field, { label: '自定义视觉要求' }, h('input', { className: 'ecs-input', value: brandCustomSettings, placeholder: '如 极简北欧风、留白充足', onChange: (e) => setBrandCustomSettings(e.target.value) })),
            h('div', { className: 'ecs-row' },
              h(Field, { label: '敏感词库' },
                h('select', { className: 'ecs-select', value: sensitiveId, onChange: (e) => setSensitiveId(e.target.value) },
                  h('option', { value: '' }, '不启用'),
                  (state?.libraries || []).filter((l) => l.type === 'sensitive').map((l) => h('option', { key: l.id, value: l.id }, l.name)),
                ),
              ),
              h(Field, { label: '替换词库' },
                h('select', { className: 'ecs-select', value: replaceId, onChange: (e) => setReplaceId(e.target.value) },
                  h('option', { value: '' }, '不启用'),
                  (state?.libraries || []).filter((l) => l.type === 'replace').map((l) => h('option', { key: l.id, value: l.id }, l.name)),
                ),
              ),
            ),
            h(Field, { label: '排版素材' },
              h('select', { className: 'ecs-select', value: layoutId, onChange: (e) => setLayoutId(e.target.value) },
                h('option', { value: '' }, '默认排版'),
                (state?.materials || []).map((m) => h('option', { key: m.id, value: m.id }, (m.source === 'SYSTEM' ? '官方 · ' : '我的 · ') + m.name)),
              ),
            ),
            h('div', { style: { marginTop: 14, display: 'flex', gap: 10, alignItems: 'center' } },
              h('button', { className: 'ecs-btn primary', disabled: busy, onClick: onGenerate }, busy ? '提交中…' : '开始生成'),
              h('span', { className: 'ecs-muted' }, estimatedCount()),
              h('span', { className: 'ecs-muted', style: { marginLeft: 'auto' } }, estimatedCostText()),
            ),
            error ? h('div', { className: 'ecs-err', style: { marginTop: 8 } }, error) : null,
            notice ? h('div', { className: 'ecs-ok', style: { marginTop: 8 } }, notice) : null,
          ),
          h('div', { className: 'ecs-results' }, renderResultArea()),
        )
      }

      async function onRetry(index) {
        setError(''); setNotice('')
        try {
          if (!task) return
          const r = await api('/retry', { method: 'POST', body: { taskId: task.id, index } })
          setNotice('已重试原任务 #' + index + ' → 新任务 ' + r.retryTaskId)
          startPolling(r.retryTaskId)
        } catch (e) { setError(String(e.message || e)) }
      }

      function renderResultArea() {
        if (!task) {
          return h('div', { className: 'ecs-empty' }, '生成结果将显示在这里。在左侧配置后点击「开始生成」。')
        }
        const done = (task.items || []).filter((i) => i.status === 'done').length
        const total = (task.items || []).length
        const pct = total ? Math.round((done / total) * 100) : 0
        return h('div', null,
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' } },
            h('div', { className: 'ecs-title', style: { fontSize: 14 } }, '任务 ' + task.id),
            h('span', { className: 'ecs-pill' }, task.platform || 'Other'),
            h('span', { className: 'ecs-pill' }, task.type),
            h('span', { className: 'ecs-pill' }, task.status),
            h('span', { className: 'ecs-muted' }, done + ' / ' + total + ' 完成'),
            h('button', { className: 'ecs-btn', style: { marginLeft: 'auto' }, onClick: () => onDownload(task.id) }, '打包下载 zip'),
          ),
          h('div', { className: 'ecs-progress' }, h('i', { style: { width: pct + '%' } })),
          notice ? h('div', { className: 'ecs-ok', style: { margin: '6px 0' } }, notice) : null,
          error ? h('div', { className: 'ecs-err', style: { margin: '6px 0' } }, error) : null,
          (task.items || []).map((item) => h('div', { key: item.index, style: { marginBottom: 14 } },
            h('div', { style: { marginBottom: 6 } },
              h('span', { className: 'ecs-pill' }, '#' + item.index + ' ' + item.kind),
              h('span', { className: 'ecs-pill' }, item.status),
              item.title ? h('span', null, item.title) : null,
              item.error ? h('div', { className: 'ecs-err' }, item.error) : null,
              item.status === 'failed' ? h('button', { className: 'ecs-btn', style: { marginTop: 4 }, onClick: () => onRetry(item.index) }, '重试此图') : null,
            ),
            h('div', { className: 'ecs-grid' },
              (item.outputs || []).map((out, i) => h('div', { key: i, className: 'ecs-card' },
                h('a', { href: imageUrl(out.path), target: '_blank', rel: 'noreferrer' },
                  h('img', { src: imageUrl(out.path), alt: out.path, loading: 'lazy' }),
                ),
                h('div', { className: 'ecs-card-meta' }, (out.width || '?') + '×' + (out.height || '?') + ' · ' + out.path.split('/').pop()),
              )),
            ),
          )),
        )
      }

      function renderBrands() {
        return h('div', { className: 'ecs-results', style: { flex: 1 } },
          h('div', { className: 'ecs-section-title' }, '品牌库'),
          h('div', { className: 'ecs-row', style: { maxWidth: 720 } },
            h(Field, { label: '预设名称' }, h('input', { className: 'ecs-input', value: brandName, onChange: (e) => setBrandName(e.target.value) })),
            h(Field, { label: '品牌主色（逗号分隔，≤8 个 #RRGGBB）' }, h('input', { className: 'ecs-input', value: brandColorsText, onChange: (e) => setBrandColorsText(e.target.value) })),
          ),
          h('button', { className: 'ecs-btn primary', onClick: onSaveBrand }, '存入品牌库'),
          error ? h('div', { className: 'ecs-err', style: { marginTop: 8 } }, error) : null,
          notice ? h('div', { className: 'ecs-ok', style: { marginTop: 8 } }, notice) : null,
          h('div', { style: { marginTop: 16 } },
            (state?.brands || []).length === 0 ? h('div', { className: 'ecs-empty' }, '品牌库为空') :
              (state.brands || []).map((b) => h('div', { key: b.name, style: { display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: '1px solid var(--dsw-alias-border-l1)' } },
                h('div', { style: { display: 'flex', gap: 4 } },
                  (b.brandColor || []).map((c) => h('span', { key: c, title: c, style: { width: 16, height: 16, borderRadius: 4, background: c, border: '1px solid var(--dsw-alias-border-l2)' } })),
                ),
                h('b', null, b.name),
                h('span', { className: 'ecs-muted' }, [b.fontStyle, b.salesRegion, b.language].filter(Boolean).join(' · ')),
                h('button', { className: 'ecs-btn', style: { marginLeft: 'auto' }, onClick: () => onDeleteBrand(b.name) }, '删除'),
              )),
          ),
        )
      }

      function renderWords() {
        return h('div', { className: 'ecs-results', style: { flex: 1 } },
          h('div', { className: 'ecs-section-title' }, '合规词库'),
          h('div', { className: 'ecs-row', style: { maxWidth: 760 } },
            h(Field, { label: '词库 ID' }, h('input', { className: 'ecs-input', value: wordId, onChange: (e) => setWordId(e.target.value), placeholder: '如 sens-001' })),
            h(Field, { label: '名称' }, h('input', { className: 'ecs-input', value: wordName, onChange: (e) => setWordName(e.target.value) })),
            h(Field, { label: '类型' },
              h('select', { className: 'ecs-select', value: wordType, onChange: (e) => setWordType(e.target.value) },
                h('option', { value: 'sensitive' }, '敏感词库（AI 改写）'),
                h('option', { value: 'replace' }, '替换词库（确定性替换）'),
              ),
            ),
          ),
          h(Field, { label: '词条（换行或逗号分隔）' }, h('textarea', { className: 'ecs-area', value: wordWords, onChange: (e) => setWordWords(e.target.value), style: { maxWidth: 760 } })),
          wordType === 'replace' ? h(Field, { label: '替换映射（每行一条：原词 => 替换词）' }, h('textarea', { className: 'ecs-area', value: wordPairs, onChange: (e) => setWordPairs(e.target.value), style: { maxWidth: 760 } })) : null,
          h('button', { className: 'ecs-btn primary', onClick: onSaveWords }, '保存词库'),
          error ? h('div', { className: 'ecs-err', style: { marginTop: 8 } }, error) : null,
          notice ? h('div', { className: 'ecs-ok', style: { marginTop: 8 } }, notice) : null,
          h('div', { style: { marginTop: 16 } },
            (state?.libraries || []).length === 0 ? h('div', { className: 'ecs-empty' }, '还没有词库') :
              (state.libraries || []).map((l) => h('div', { key: l.id, style: { display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: '1px solid var(--dsw-alias-border-l1)' } },
                h('span', { className: 'ecs-pill' }, l.type),
                h('b', null, l.name),
                h('span', { className: 'ecs-muted' }, (l.words || []).join('、')),
                h('button', { className: 'ecs-btn', style: { marginLeft: 'auto' }, onClick: () => onDeleteWords(l.id) }, '删除'),
              )),
          ),
        )
      }

      function renderMaterials() {
        const mats = state?.materials || []
        return h('div', { className: 'ecs-results', style: { flex: 1 } },
          h('div', { className: 'ecs-section-title' }, '排版素材（官方推荐 / 我的）'),
          h('div', { className: 'ecs-row', style: { maxWidth: 760 } },
            h(Field, { label: '池' },
              h('select', { className: 'ecs-select', value: matKind, onChange: (e) => setMatKind(e.target.value) },
                h('option', { value: 'point' }, '卖点/A+ 排版'),
                h('option', { value: 'size' }, '尺寸图排版'),
              ),
            ),
            h(Field, { label: '名称（上传时）' }, h('input', { className: 'ecs-input', value: matName, onChange: (e) => setMatName(e.target.value) })),
            h(Field, { label: '上传参考图（jpg/png/webp ≤10MB）' },
              h('label', { className: 'ecs-btn', style: { cursor: 'pointer' } },
                busyMat ? '上传分析中…' : '上传我的排版',
                h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', style: { display: 'none' }, onChange: (e) => { onPickMaterialFile(e.target.files && e.target.files[0]); e.target.value = '' } }),
              ),
            ),
          ),
          error ? h('div', { className: 'ecs-err', style: { marginTop: 8 } }, error) : null,
          notice ? h('div', { className: 'ecs-ok', style: { marginTop: 8 } }, notice) : null,
          h('div', { className: 'ecs-grid' },
            mats.map((m) => h('div', { key: m.id, className: 'ecs-card' },
              h('div', { className: 'ecs-card-meta', style: { padding: 10 } },
                h('div', null, h('span', { className: 'ecs-pill' }, m.source === 'SYSTEM' ? '官方' : '我的'), h('span', { className: 'ecs-pill' }, m.kind === 'point' ? '卖点/A+' : '尺寸图'), h('b', null, m.name)),
                m.url ? h('img', { src: m.url, alt: m.name, style: { width: '100%', borderRadius: 6, margin: '6px 0' } }) : null,
                h('div', { className: 'ecs-muted' }, m.layoutTerm || m.analysisNote || ''),
                m.source !== 'SYSTEM' ? h('div', { style: { marginTop: 6 } }, h('button', { className: 'ecs-btn', onClick: () => onDeleteMaterial(m.id) }, '删除')) : null,
              ),
            )),
          ),
        )
      }

      function renderHistory() {
        const runs = (state?.history || []).filter((r) => !histPlatform || r.platform === histPlatform)
        return h('div', { className: 'ecs-results', style: { flex: 1 } },
          h('div', { className: 'ecs-section-title' }, '历史记录'),
          h('div', { style: { maxWidth: 300, marginBottom: 12 } },
            h('select', { className: 'ecs-select', value: histPlatform, onChange: (e) => setHistPlatform(e.target.value) },
              h('option', { value: '' }, '全部平台'),
              (state?.platforms || []).map((p) => h('option', { key: p.key, value: p.key }, p.label)),
            ),
          ),
          error ? h('div', { className: 'ecs-err', style: { marginBottom: 8 } }, error) : null,
          notice ? h('div', { className: 'ecs-ok', style: { marginBottom: 8 } }, notice) : null,
          runs.length === 0 ? h('div', { className: 'ecs-empty' }, '还没有历史记录') :
            runs.map((r) => {
              const expanded = expandedHistory === r.taskId
              const outputs = r.outputs || []
              return h('div', { key: r.taskId, style: { borderBottom: '1px solid var(--dsw-alias-border-l1)' } },
                h('div', {
                  style: { display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', cursor: 'pointer' },
                  title: '点击展开 / 收起图片',
                  onClick: () => setExpandedHistory(expanded ? null : r.taskId),
                },
                  h('span', { style: { display: 'inline-block', width: 12, color: 'var(--dsw-alias-label-secondary)', transform: expanded ? 'rotate(90deg)' : 'none', transition: 'transform .15s ease' } }, '▸'),
                  h('b', null, r.taskId),
                  h('span', { className: 'ecs-pill' }, r.platform),
                  h('span', { className: 'ecs-pill' }, r.type),
                  h('span', { className: 'ecs-muted' }, (r.imageCount || 0) + ' 张 · ' + new Date(r.createdAt).toLocaleString()),
                  h('button', { className: 'ecs-btn', style: { marginLeft: 'auto' }, onClick: (e) => { e.stopPropagation(); onDownload(r.taskId) } }, '打包下载'),
                  h('button', { className: 'ecs-btn', onClick: (e) => { e.stopPropagation(); onDeleteHistory(r.taskId) } }, '删除'),
                ),
                expanded ? h('div', { style: { padding: '4px 0 14px 22px' } },
                  outputs.length ? h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 12 } },
                    outputs.map((out, index) => h('div', { key: index, style: { width: 132 } },
                      h('img', {
                        src: imageUrl(out.path), alt: out.path, loading: 'lazy',
                        style: { display: 'block', width: 132, height: 132, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-2)', cursor: 'zoom-in' },
                        onClick: () => setPreviewImage({ taskId: r.taskId, src: imageUrl(out.path), title: out.path }),
                      }),
                      h('div', { className: 'ecs-muted', style: { fontSize: 11, marginTop: 4, textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' } }, out.kind + (out.width ? ' · ' + out.width + '×' + out.height : '')),
                    )),
                  ) : h('div', { className: 'ecs-muted' }, '该记录没有可显示的图片（可能来自对话工具生成或图片已被清理）'),
                ) : null,
              )
            }),
        )
      }

      const tabButton = (key, label) => h('button', { key, className: 'ecs-tab' + (tab === key ? ' on' : ''), onClick: () => setTab(key) }, label)

      return h('div', { className: 'ecs-root' },
        h('style', null, CSS),
        h('div', { className: 'ecs-head' },
          h('div', { className: 'ecs-title' }, '电商套图工作台'),
          h('span', { className: 'ecs-muted' }, state
            ? ('图像 ' + state.settings.imageModel + ' · 文本 ' + state.settings.planningModel + ' · 视觉 ' + state.settings.visionModel)
            : ''),
          h('div', { className: 'ecs-tabs' },
            tabButton('create', '套图制作'),
            tabButton('brands', '品牌库'),
            tabButton('words', '合规词库'),
            tabButton('materials', '排版素材'),
            tabButton('history', '历史记录'),
            tabButton('models', '模型设置'),
          ),
        ),
        loadError ? h('div', { className: 'ecs-err', style: { padding: '8px 18px' } }, '加载失败：' + loadError) : null,
        tab === 'create' ? renderCreate()
          : tab === 'brands' ? renderBrands()
          : tab === 'words' ? renderWords()
          : tab === 'materials' ? renderMaterials()
          : tab === 'history' ? renderHistory()
          : h(ModelSettings, { onSaved: refresh }),
        previewImage ? h('div', {
          style: { position: 'fixed', inset: 0, zIndex: 3000, background: 'rgba(0,0,0,0.78)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 },
          onClick: () => setPreviewImage(null),
        },
          h('div', {
            style: { position: 'relative', maxWidth: '92vw', maxHeight: '90vh', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 },
            onClick: (e) => e.stopPropagation(),
          },
            h('img', { src: previewImage.src, alt: previewImage.title, style: { maxWidth: '90vw', maxHeight: '82vh', objectFit: 'contain', borderRadius: 8, boxShadow: '0 8px 40px rgba(0,0,0,.5)', background: '#111' } }),
            h('div', { style: { color: '#fff', fontSize: 12, opacity: .85, maxWidth: '80vw', textAlign: 'center', wordBreak: 'break-all' } }, previewImage.title),
            h('button', { className: 'ecs-btn', onClick: () => setPreviewImage(null) }, '关闭预览'),
          ),
        ) : null,
      )
    }

    // Sidebar panel icon: 16x16 glyph matching the built-in product icons' fill and stroke weight.
    function SuiteIcon({ size }) {
      const s = size || 16
      return h('svg', { viewBox: '0 0 16 16', width: s, height: s, 'aria-hidden': true, fill: 'none', style: { display: 'block' } },
        h('path', { d: 'M5.35 5.9V4.55C5.35 3.14 6.445 2 7.8 2H8.2C9.555 2 10.65 3.14 10.65 4.55V5.9', fill: 'none', stroke: 'currentColor', strokeWidth: 1.35, strokeLinecap: 'round' }),
        h('rect', { x: 1.55, y: 5.35, width: 12.9, height: 9, rx: 2.1, fill: 'none', stroke: 'currentColor', strokeWidth: 1.45 }),
        h('circle', { cx: 11, cy: 8.15, r: 0.95, fill: 'currentColor' }),
        h('path', { d: 'M3.45 12.1L5.55 9.65C5.82 9.34 6.28 9.34 6.55 9.65L8.05 11.37L8.85 10.57C9.12 10.3 9.55 10.3 9.82 10.57L11.55 12.55', fill: 'none', stroke: 'currentColor', strokeWidth: 1.25, strokeLinecap: 'round', strokeLinejoin: 'round' }),
      )
    }

    const PANEL_ID = 'ecom-suite'

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          label: '电商套图',
          order: 20,
        }, SuiteIcon))
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
        }, Workbench))
      },
    }
  },
})
