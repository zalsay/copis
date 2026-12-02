/** 草稿只保留来源地址，不带 URL 中可能含身份凭据的查询与片段。 */
export function conversationPageUrl(raw: string): string {
  const url = new URL(raw)
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw new Error('请先打开 HTTP(S) 网页')
  url.search = ''
  url.hash = ''
  const value = url.href
  if (value.length > 2_000) throw new Error('网页地址过长，无法加入对话')
  return value
}

/** 在 Chromium 的独立世界运行；函数体必须自包含。 */
export function collectVisibleWebPageText(limit: number): string {
  const root = document.body
  if (!root) return ''
  const blocked = 'script,style,noscript,template,form,input,textarea,select,option,button,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[hidden],[aria-hidden="true"],iframe,svg'
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (node.nodeType !== Node.ELEMENT_NODE) return NodeFilter.FILTER_ACCEPT
      const el = node as Element
      if (el.matches(blocked)) return NodeFilter.FILTER_REJECT
      const style = getComputedStyle(el)
      return style.display === 'none' || style.visibility !== 'visible' || style.opacity === '0'
        ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
    },
  })
  let text = ''
  for (let count = 0, node = walker.nextNode(); node && count < 30_000 && text.length < limit; node = walker.nextNode(), count++) {
    if (node.nodeType === Node.TEXT_NODE) text += (node.nodeValue ?? '').slice(0, limit - text.length)
    else if ((node as Element).matches('article,section,main,div,p,li,h1,h2,h3,h4,h5,h6,tr,br')) text += '\n'
  }
  return text.replace(/[\t\r ]+/g, ' ').replace(/\n\s*\n+/g, '\n\n').trim()
}
