window.__ModuleLoader__.load({
  id: "@copis-ext/creation-web",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __moduleCache = /* @__PURE__ */ new WeakMap;
var __toCommonJS = (from) => {
  var entry = __moduleCache.get(from), desc;
  if (entry)
    return entry;
  entry = __defProp({}, "__esModule", { value: true });
  if (from && typeof from === "object" || typeof from === "function")
    __getOwnPropNames(from).map((key) => !__hasOwnProp.call(entry, key) && __defProp(entry, key, {
      get: () => from[key],
      enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable
    }));
  __moduleCache.set(from, entry);
  return entry;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, {
      get: all[name],
      enumerable: true,
      configurable: true,
      set: (newValue) => all[name] = () => newValue
    });
};

// dsh-plugins/copis-creation-web/src/client.tsx
var exports_client = {};
__export(exports_client, {
  inject: () => inject,
  apply: () => apply,
  CreationSidebarNavigation: () => CreationSidebarNavigation,
  CopisShellOverlayManager: () => CopisShellOverlayManager
});
module.exports = __toCommonJS(exports_client);

// ../../packages/shared/src/types/dsh.ts
var DSH_SIDEBAR_MIN_WIDTH = 264;
var DSH_SIDEBAR_MAX_WIDTH = 420;
function isDshExpandedSidebarWidth(width) {
  return typeof width === "number" && width >= DSH_SIDEBAR_MIN_WIDTH && width <= DSH_SIDEBAR_MAX_WIDTH;
}
var ROOM_ACTION_LABELS = { roster: "群智能体", copy: "复制分享码", leave: "退出群", dissolve: "解散群" };

// ../../../../../../dev/copis/node_modules/lucide-react/dist/esm/createLucideIcon.js
var import_react2 = require("react");

// ../../../../../../dev/copis/node_modules/lucide-react/dist/esm/shared/src/utils.js
var toKebabCase = (string) => string.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
var mergeClasses = (...classes) => classes.filter((className, index, array) => {
  return Boolean(className) && className.trim() !== "" && array.indexOf(className) === index;
}).join(" ").trim();

// ../../../../../../dev/copis/node_modules/lucide-react/dist/esm/Icon.js
var import_react = require("react");

// ../../../../../../dev/copis/node_modules/lucide-react/dist/esm/defaultAttributes.js
var defaultAttributes = {
  xmlns: "http://www.w3.org/2000/svg",
  width: 24,
  height: 24,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round"
};

// ../../../../../../dev/copis/node_modules/lucide-react/dist/esm/Icon.js
var Icon = import_react.forwardRef(({
  color = "currentColor",
  size = 24,
  strokeWidth = 2,
  absoluteStrokeWidth,
  className = "",
  children,
  iconNode,
  ...rest
}, ref) => {
  return import_react.createElement("svg", {
    ref,
    ...defaultAttributes,
    width: size,
    height: size,
    stroke: color,
    strokeWidth: absoluteStrokeWidth ? Number(strokeWidth) * 24 / Number(size) : strokeWidth,
    className: mergeClasses("lucide", className),
    ...rest
  }, [
    ...iconNode.map(([tag, attrs]) => import_react.createElement(tag, attrs)),
    ...Array.isArray(children) ? children : [children]
  ]);
});

// ../../../../../../dev/copis/node_modules/lucide-react/dist/esm/createLucideIcon.js
var createLucideIcon = (iconName, iconNode) => {
  const Component = import_react2.forwardRef(({ className, ...props }, ref) => import_react2.createElement(Icon, {
    ref,
    iconNode,
    className: mergeClasses(`lucide-${toKebabCase(iconName)}`, className),
    ...props
  }));
  Component.displayName = `${iconName}`;
  return Component;
};

// ../../../../../../dev/copis/node_modules/lucide-react/dist/esm/icons/book-open.js
var BookOpen = createLucideIcon("BookOpen", [
  ["path", { d: "M12 7v14", key: "1akyts" }],
  [
    "path",
    {
      d: "M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z",
      key: "ruj8y"
    }
  ]
]);

// ../../../../../../dev/copis/node_modules/lucide-react/dist/esm/icons/bot.js
var Bot = createLucideIcon("Bot", [
  ["path", { d: "M12 8V4H8", key: "hb8ula" }],
  ["rect", { width: "16", height: "12", x: "4", y: "8", rx: "2", key: "enze0r" }],
  ["path", { d: "M2 14h2", key: "vft8re" }],
  ["path", { d: "M20 14h2", key: "4cs60a" }],
  ["path", { d: "M15 13v2", key: "1xurst" }],
  ["path", { d: "M9 13v2", key: "rq6x2g" }]
]);

// ../../../../../../dev/copis/node_modules/lucide-react/dist/esm/icons/chevron-down.js
var ChevronDown = createLucideIcon("ChevronDown", [
  ["path", { d: "m6 9 6 6 6-6", key: "qrunsl" }]
]);

// ../../../../../../dev/copis/node_modules/lucide-react/dist/esm/icons/chevron-right.js
var ChevronRight = createLucideIcon("ChevronRight", [
  ["path", { d: "m9 18 6-6-6-6", key: "mthhwq" }]
]);

// ../../../../../../dev/copis/node_modules/lucide-react/dist/esm/icons/copy.js
var Copy = createLucideIcon("Copy", [
  ["rect", { width: "14", height: "14", x: "8", y: "8", rx: "2", ry: "2", key: "17jyea" }],
  ["path", { d: "M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2", key: "zix9uf" }]
]);

// ../../../../../../dev/copis/node_modules/lucide-react/dist/esm/icons/ellipsis.js
var Ellipsis = createLucideIcon("Ellipsis", [
  ["circle", { cx: "12", cy: "12", r: "1", key: "41hilf" }],
  ["circle", { cx: "19", cy: "12", r: "1", key: "1wjl8i" }],
  ["circle", { cx: "5", cy: "12", r: "1", key: "1pcz8c" }]
]);

// ../../../../../../dev/copis/node_modules/lucide-react/dist/esm/icons/log-in.js
var LogIn = createLucideIcon("LogIn", [
  ["path", { d: "M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4", key: "u53s6r" }],
  ["polyline", { points: "10 17 15 12 10 7", key: "1ail0h" }],
  ["line", { x1: "15", x2: "3", y1: "12", y2: "12", key: "v6grx8" }]
]);

// ../../../../../../dev/copis/node_modules/lucide-react/dist/esm/icons/log-out.js
var LogOut = createLucideIcon("LogOut", [
  ["path", { d: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4", key: "1uf3rs" }],
  ["polyline", { points: "16 17 21 12 16 7", key: "1gabdz" }],
  ["line", { x1: "21", x2: "9", y1: "12", y2: "12", key: "1uyos4" }]
]);

// ../../../../../../dev/copis/node_modules/lucide-react/dist/esm/icons/message-square-plus.js
var MessageSquarePlus = createLucideIcon("MessageSquarePlus", [
  ["path", { d: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z", key: "1lielz" }],
  ["path", { d: "M12 7v6", key: "lw1j43" }],
  ["path", { d: "M9 10h6", key: "9gxzsh" }]
]);

// ../../../../../../dev/copis/node_modules/lucide-react/dist/esm/icons/plus.js
var Plus = createLucideIcon("Plus", [
  ["path", { d: "M5 12h14", key: "1ays0h" }],
  ["path", { d: "M12 5v14", key: "s699le" }]
]);

// ../../../../../../dev/copis/node_modules/lucide-react/dist/esm/icons/rotate-cw.js
var RotateCw = createLucideIcon("RotateCw", [
  ["path", { d: "M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8", key: "1p45f6" }],
  ["path", { d: "M21 3v5h-5", key: "1q7to0" }]
]);

// ../../../../../../dev/copis/node_modules/lucide-react/dist/esm/icons/settings.js
var Settings = createLucideIcon("Settings", [
  [
    "path",
    {
      d: "M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z",
      key: "1qme2f"
    }
  ],
  ["circle", { cx: "12", cy: "12", r: "3", key: "1v7zrd" }]
]);

// ../../../../../../dev/copis/node_modules/lucide-react/dist/esm/icons/trash-2.js
var Trash2 = createLucideIcon("Trash2", [
  ["path", { d: "M3 6h18", key: "d0wm0j" }],
  ["path", { d: "M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6", key: "4alrt4" }],
  ["path", { d: "M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2", key: "v07s0e" }],
  ["line", { x1: "10", x2: "10", y1: "11", y2: "17", key: "1uufr5" }],
  ["line", { x1: "14", x2: "14", y1: "11", y2: "17", key: "xtxkd" }]
]);

// ../../../../../../dev/copis/node_modules/lucide-react/dist/esm/icons/trending-up.js
var TrendingUp = createLucideIcon("TrendingUp", [
  ["polyline", { points: "22 7 13.5 15.5 8.5 10.5 2 17", key: "126l90" }],
  ["polyline", { points: "16 7 22 7 22 13", key: "kwv8wd" }]
]);

// ../../../../../../dev/copis/node_modules/lucide-react/dist/esm/icons/users-round.js
var UsersRound = createLucideIcon("UsersRound", [
  ["path", { d: "M18 21a8 8 0 0 0-16 0", key: "3ypg7q" }],
  ["circle", { cx: "10", cy: "8", r: "5", key: "o932ke" }],
  ["path", { d: "M22 20c0-3.37-2-6.5-4-8a5 5 0 0 0-.45-8.3", key: "10s06x" }]
]);
// dsh-plugins/copis-creation-web/src/client.tsx
var import_react5 = require("react");
var import_react_dom = require("react-dom");

// dsh-plugins/copis-creation-web/src/SharedRoomSection.tsx
var import_react3 = require("react");
var jsx_runtime = require("react/jsx-runtime");
var empty = {
  type: "COPIS_SHARED_ROOM_SIDEBAR",
  status: "loading",
  rooms: [],
  epoch: -1,
  selected: null,
  busy: false
};
var moreIcons = { roster: UsersRound, copy: Copy, leave: LogOut, dissolve: Trash2 };
function RoomActionMenu({ disabled, label, menuLabel, row, items, choose }) {
  const anchor = "--copis-room-" + import_react3.useId().replace(/[^a-z0-9_-]/gi, "");
  const [open, setOpen] = import_react3.useState(false);
  const root = import_react3.useRef(null);
  const menu = import_react3.useRef(null);
  const trigger = import_react3.useRef(null);
  import_react3.useLayoutEffect(() => {
    if (!open)
      return;
    if (disabled) {
      setOpen(false);
      return;
    }
    const panel = menu.current;
    panel.popover = "manual";
    panel.showPopover();
    panel.querySelector("button")?.focus();
    const outside = (event) => {
      if (!root.current?.contains(event.target))
        setOpen(false);
    };
    const dismiss = () => setOpen(false);
    document.addEventListener("pointerdown", outside, true);
    window.addEventListener("blur", dismiss);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("blur", dismiss);
    };
  }, [open, disabled]);
  return /* @__PURE__ */ jsx_runtime.jsxs("div", {
    ref: root,
    style: { "--copis-room-anchor": anchor },
    onKeyDown: (e) => {
      if (!open)
        return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const items2 = Array.from(menu.current.querySelectorAll("button"));
        const index = items2.indexOf(document.activeElement);
        items2[(index + (e.key === "ArrowDown" ? 1 : -1) + items2.length) % items2.length]?.focus();
      }
    },
    onBlur: (e) => {
      if (!e.currentTarget.contains(e.relatedTarget))
        setOpen(false);
    },
    children: [
      /* @__PURE__ */ jsx_runtime.jsx("button", {
        ref: trigger,
        type: "button",
        className: row ? "copis-room-action copis-room-more" : "copis-room-action",
        disabled,
        "aria-label": label,
        title: label,
        "aria-haspopup": "menu",
        "aria-expanded": open,
        onClick: () => setOpen(!open),
        children: row ? /* @__PURE__ */ jsx_runtime.jsx(Ellipsis, {}) : /* @__PURE__ */ jsx_runtime.jsx(Plus, {})
      }),
      open && /* @__PURE__ */ jsx_runtime.jsx("div", {
        ref: menu,
        role: "menu",
        "aria-label": menuLabel,
        className: "copis-room-action-menu",
        children: items.map(([tab, label2, Icon2]) => /* @__PURE__ */ jsx_runtime.jsxs("button", {
          type: "button",
          role: "menuitem",
          "aria-label": label2,
          onClick: () => {
            setOpen(false);
            choose(tab);
          },
          children: [
            /* @__PURE__ */ jsx_runtime.jsx(Icon2, {
              "aria-hidden": "true"
            }),
            label2
          ]
        }, tab))
      })
    ]
  });
}
function SharedRoomSection({ wide, active, open, directory }) {
  const unreadDescriptionId = import_react3.useId();
  const [expanded, setExpanded] = import_react3.useState(true);
  const [snapshot, setSnapshot] = import_react3.useState(empty);
  import_react3.useEffect(() => {
    const onSnapshot = (e) => {
      if (e.source && e.source !== window || e.origin && e.origin !== window.location.origin)
        return;
      const s = e.data;
      if (s?.type !== empty.type || !Array.isArray(s.rooms) || !s.rooms.every((r) => typeof r?.id === "string" && typeof r.name === "string"))
        return;
      setSnapshot({
        type: empty.type,
        epoch: Number.isSafeInteger(s.epoch) ? s.epoch : -1,
        status: s.status ?? "loading",
        rooms: s.rooms,
        selected: s.selected ?? null,
        busy: s.busy === true
      });
    };
    window.addEventListener("message", onSnapshot);
    directory("sidebar-sync");
    return () => window.removeEventListener("message", onSnapshot);
  }, [directory]);
  const disabled = snapshot.busy || snapshot.status === "signed-out";
  const hasUnread = snapshot.rooms.some((room) => room.unread === true);
  if (!wide)
    return /* @__PURE__ */ jsx_runtime.jsxs("button", {
      type: "button",
      className: "copis-rail-menu-item copis-workspace-group-entry",
      "aria-label": "群聊协作",
      "aria-describedby": hasUnread ? unreadDescriptionId : undefined,
      title: "群聊协作",
      "data-active": active,
      onClick: () => {
        setExpanded(true);
        open();
      },
      children: [
        /* @__PURE__ */ jsx_runtime.jsx(UsersRound, {
          size: 16
        }),
        hasUnread && /* @__PURE__ */ jsx_runtime.jsxs(jsx_runtime.Fragment, {
          children: [
            /* @__PURE__ */ jsx_runtime.jsx("span", {
              className: "copis-room-unread-dot",
              "aria-hidden": "true"
            }),
            /* @__PURE__ */ jsx_runtime.jsx("span", {
              id: unreadDescriptionId,
              className: "copis-room-sr-only",
              children: "有未读消息"
            })
          ]
        })
      ]
    });
  return /* @__PURE__ */ jsx_runtime.jsxs("section", {
    className: "copis-room-section",
    "aria-label": "群聊协作目录",
    children: [
      hasUnread && /* @__PURE__ */ jsx_runtime.jsx("span", {
        id: unreadDescriptionId,
        className: "copis-room-sr-only",
        children: "有未读消息"
      }),
      /* @__PURE__ */ jsx_runtime.jsxs("div", {
        className: "copis-room-heading",
        children: [
          /* @__PURE__ */ jsx_runtime.jsxs("button", {
            type: "button",
            className: "copis-menu-item copis-room-toggle",
            "aria-label": "群聊协作",
            "aria-describedby": !expanded && hasUnread ? unreadDescriptionId : undefined,
            "aria-expanded": expanded,
            onClick: () => {
              if (!expanded && !disabled)
                directory("refresh");
              setExpanded(!expanded);
            },
            children: [
              expanded ? /* @__PURE__ */ jsx_runtime.jsx(ChevronDown, {}) : /* @__PURE__ */ jsx_runtime.jsx(ChevronRight, {}),
              !expanded && hasUnread && /* @__PURE__ */ jsx_runtime.jsx("span", {
                className: "copis-room-unread-slot",
                "aria-hidden": "true",
                children: /* @__PURE__ */ jsx_runtime.jsx("span", {
                  className: "copis-room-unread-dot"
                })
              }),
              /* @__PURE__ */ jsx_runtime.jsx("span", {
                className: "copis-room-heading-label",
                children: "群聊协作"
              })
            ]
          }),
          /* @__PURE__ */ jsx_runtime.jsx(RoomActionMenu, {
            disabled,
            label: "群聊操作",
            menuLabel: "群聊操作菜单",
            items: [["create", "创建群聊", MessageSquarePlus], ["join", "加入群聊", LogIn]],
            choose: (tab) => {
              setExpanded(true);
              open(tab);
            }
          })
        ]
      }),
      expanded && /* @__PURE__ */ jsx_runtime.jsxs("div", {
        className: "copis-room-children",
        "aria-label": "我的共享群",
        children: [
          snapshot.rooms.map((room) => /* @__PURE__ */ jsx_runtime.jsxs("div", {
            className: "copis-room-row",
            children: [
              /* @__PURE__ */ jsx_runtime.jsxs("button", {
                type: "button",
                className: "copis-menu-item",
                disabled: snapshot.busy,
                "data-active": active && snapshot.selected === room.id,
                "aria-current": active && snapshot.selected === room.id ? "page" : undefined,
                "aria-label": room.name,
                "aria-describedby": room.unread === true ? unreadDescriptionId : undefined,
                title: room.name,
                onClick: () => open(`room:${room.id}`),
                children: [
                  /* @__PURE__ */ jsx_runtime.jsx("span", {
                    className: "copis-room-unread-slot",
                    "aria-hidden": "true",
                    children: room.unread === true && /* @__PURE__ */ jsx_runtime.jsx("span", {
                      className: "copis-room-unread-dot"
                    })
                  }),
                  /* @__PURE__ */ jsx_runtime.jsx("span", {
                    children: room.name
                  })
                ]
              }),
              Array.isArray(room.actions) && room.actions.length > 0 && /* @__PURE__ */ jsx_runtime.jsx(RoomActionMenu, {
                row: true,
                disabled: disabled || snapshot.epoch < 0,
                label: `管理「${room.name}」`,
                menuLabel: `${room.name}管理菜单`,
                items: room.actions.filter((a) => Object.hasOwn(ROOM_ACTION_LABELS, a)).map((a) => [a, ROOM_ACTION_LABELS[a], moreIcons[a]]),
                choose: (action) => directory(`manage:${snapshot.epoch}:${action}:${room.id}`)
              })
            ]
          }, `${snapshot.epoch}:${room.id}`)),
          snapshot.status === "error" ? /* @__PURE__ */ jsx_runtime.jsxs("button", {
            type: "button",
            className: "copis-menu-item",
            onClick: () => directory("refresh"),
            children: [
              /* @__PURE__ */ jsx_runtime.jsx(RotateCw, {}),
              "重试加载群列表"
            ]
          }) : !snapshot.rooms.length && /* @__PURE__ */ jsx_runtime.jsx("small", {
            children: snapshot.status === "signed-out" ? "登录后可查看共享群" : snapshot.status === "loading" ? "正在读取…" : "暂无共享群"
          })
        ]
      })
    ]
  });
}

// dsh-plugins/copis-creation-web/src/MediaPreview.tsx
var import_react4 = require("react");
var jsx_runtime2 = require("react/jsx-runtime");
function stopMedia(element) {
  if (!element?.hasAttribute("src"))
    return;
  element.pause();
  element.removeAttribute("src");
  element.load();
}
function MediaPreview({ resourceAddress, content, useResource, useTabInfo, bridge }) {
  const meta = useResource(resourceAddress);
  const { tab } = useTabInfo();
  const path = meta.value?.absolutePath;
  const version = meta.value?.version;
  const prepare = bridge?.prepareMediaPreview;
  const release = bridge?.releaseMediaPreview;
  const [state, setState] = import_react4.useState({ status: "loading" });
  const element = import_react4.useRef(null);
  const lease = import_react4.useRef(null);
  const reported = import_react4.useRef(false);
  const callbacks = import_react4.useRef(content);
  callbacks.current = content;
  const disposeRef = import_react4.useRef(() => {});
  const bindElement = import_react4.useCallback((node) => {
    if (element.current !== node)
      stopMedia(element.current);
    element.current = node;
  }, []);
  import_react4.useEffect(() => {
    setState({ status: "loading" });
    reported.current = false;
    disposeRef.current = () => {};
    if (!tab.visible || tab.signal.aborted)
      return;
    const fail = (error) => {
      setState({ status: "failed", error });
      callbacks.current.failed();
    };
    if (!prepare || !release) {
      fail("音视频预览需要在 Copis 桌面应用中打开");
      return;
    }
    if (!path) {
      if (meta.status !== "loading")
        fail("媒体文件不存在或无法定位");
      return;
    }
    let active = true;
    let url;
    const releaseUrl = (value) => {
      Promise.resolve().then(() => release(value)).catch(() => {});
    };
    const dispose = () => {
      if (!active)
        return;
      active = false;
      stopMedia(element.current);
      if (url) {
        if (lease.current?.url === url)
          lease.current = null;
        releaseUrl(url);
      }
    };
    disposeRef.current = dispose;
    tab.signal.addEventListener("abort", dispose, { once: true });
    Promise.resolve().then(() => prepare(path)).then((result) => {
      if (!active) {
        if (result.success)
          releaseUrl(result.url);
        return;
      }
      if (result.success === false) {
        fail(result.error);
        return;
      }
      url = result.url;
      lease.current = { url, version: version ?? String(content.revision) };
      setState({ status: "ready", media: result });
    }).catch(() => {
      if (active)
        fail("媒体文件读取失败，请重试");
    });
    return () => {
      tab.signal.removeEventListener("abort", dispose);
      dispose();
    };
  }, [resourceAddress, content.revision, path, version, meta.status, tab.visible, tab.signal, prepare, release]);
  import_react4.useEffect(() => {
    const pauseWhenHidden = () => {
      if (document.hidden)
        element.current?.pause();
    };
    document.addEventListener("visibilitychange", pauseWhenHidden);
    return () => document.removeEventListener("visibilitychange", pauseWhenHidden);
  }, []);
  if (!tab.visible)
    return null;
  const onLoadedMetadata = () => {
    if (state.status !== "ready" || lease.current?.url !== state.media.url || reported.current)
      return;
    reported.current = true;
    callbacks.current.loaded(lease.current.version);
  };
  const onError = () => {
    disposeRef.current();
    setState({ status: "failed", error: "无法播放此文件，文件可能已删除或媒体编码不受支持" });
    callbacks.current.failed();
  };
  return /* @__PURE__ */ jsx_runtime2.jsxs("div", {
    "data-copis-media-preview": true,
    style: { padding: 16, display: "flex", flexDirection: "column", gap: 12, width: "100%", height: "100%", minWidth: 0, minHeight: 0, overflow: "hidden", whiteSpace: "normal", boxSizing: "border-box", color: "var(--dsw-alias-label-primary)", background: "var(--dsw-alias-bg-base)" },
    children: [
      state.status === "loading" && /* @__PURE__ */ jsx_runtime2.jsx("p", {
        role: "status",
        children: "正在加载媒体…"
      }),
      state.status === "failed" && /* @__PURE__ */ jsx_runtime2.jsxs(jsx_runtime2.Fragment, {
        children: [
          /* @__PURE__ */ jsx_runtime2.jsx("p", {
            role: "alert",
            children: state.error
          }),
          /* @__PURE__ */ jsx_runtime2.jsx("button", {
            type: "button",
            onClick: () => callbacks.current.reload(),
            children: "重试"
          })
        ]
      }),
      state.status === "ready" && (state.media.kind === "video" ? /* @__PURE__ */ jsx_runtime2.jsx("video", {
        ref: bindElement,
        src: state.media.url,
        controls: true,
        playsInline: true,
        preload: "metadata",
        "aria-label": "MP4 视频预览",
        onLoadedMetadata,
        onError,
        style: { flex: "1 1 0", width: "100%", height: "100%", minWidth: 0, minHeight: 0, objectFit: "contain", background: "#000", borderRadius: 8 }
      }, state.media.url) : /* @__PURE__ */ jsx_runtime2.jsx("audio", {
        ref: bindElement,
        src: state.media.url,
        controls: true,
        preload: "metadata",
        "aria-label": "MP3 音频预览",
        onLoadedMetadata,
        onError,
        style: { width: "100%", minWidth: 0, flexShrink: 0 }
      }, state.media.url))
    ]
  });
}
function registerMediaPreview(ctx, getBridge) {
  const id = "@copis-ext/creation-web/media";
  ctx.effect(() => ctx.documentPreviews.register({ id, extensions: ["mp4", "mp3"], binaryExtensions: ["mp4", "mp3"], priority: "extension", title: () => "音视频", loading: "renderer" }));
  ctx.effect(() => ctx.slots.inject("sidebar.right.tab.document", () => ctx.slots.register({ name: "sidebar.right.tab.document", key: id }, (props) => /* @__PURE__ */ jsx_runtime2.jsx(MediaPreview, {
    ...props,
    bridge: getBridge()
  }))));
}

// dsh-plugins/copis-creation-web/src/session-completion.ts
function registerSessionCompletion(ctx, getBridge, host = {
  events: window,
  hasFocus: () => document.hasFocus(),
  isConversationVisible: () => !document.hidden && !document.body?.classList.contains("copis-subview-active")
}) {
  ctx.effect(() => {
    const controller = new AbortController;
    const previous = new Map;
    const generations = new Map;
    const delivered = new Map;
    let generationCounter = 0;
    const isViewed = (id) => host.hasFocus() && host.isConversationVisible() && ctx.sidebarRight.mounted.getSnapshot() === id;
    const acknowledge = () => {
      const id = ctx.sidebarRight.mounted.getSnapshot();
      if (id && isViewed(id))
        getBridge()?.reportSessionViewed?.(id);
    };
    const inspect = async (id, generation) => {
      try {
        const history = await ctx.remote.session.events({ address: { kind: "session", sessionId: id }, maxMessages: 1 }, controller.signal);
        if (!history.ok)
          return;
        const end = history.value.records.findLast(({ event }) => event.type === "turn/end")?.event;
        if (!end || end.data.reason?.kind !== "completed" || end.seq <= (delivered.get(id) ?? -1))
          return;
        const state = await ctx.remote.session.state({ sessionId: id }, controller.signal);
        const row = ctx.sessions.list.getSnapshot().byId?.[id];
        if (controller.signal.aborted || generations.get(id) !== generation || !row || row.running || !state.ok || state.value.running || state.value.queue?.length || state.value.pendingInput.length || row.projectionValues?.goal && row.projectionValues.goal.goal.phase !== "complete")
          return;
        delivered.set(id, end.seq);
        getBridge()?.reportSessionCompleted?.({
          sessionId: id,
          title: row.title || row.displayTitle || "创造模式会话",
          completionSeq: end.seq,
          viewed: isViewed(id),
          windowFocused: host.hasFocus()
        });
      } catch {
        if (!controller.signal.aborted)
          console.warn("[创造模式通知] 无法确认会话完成状态，已跳过本次提醒");
      }
    };
    const observe = () => {
      const snapshot = ctx.sessions.list.getSnapshot();
      if (snapshot.phase && snapshot.phase !== "ready") {
        previous.clear();
        generations.clear();
        return;
      }
      const ids = new Set(snapshot.ids ?? Object.keys(snapshot.byId ?? {}));
      for (const id of previous.keys()) {
        if (!ids.has(id)) {
          previous.delete(id);
          generations.delete(id);
          delivered.delete(id);
          getBridge()?.reportSessionViewed?.(id);
        }
      }
      for (const id of ids) {
        const row = snapshot.byId?.[id];
        if (!row || row.parentId || row.origin === "subagent")
          continue;
        const wasRunning = previous.get(id);
        previous.set(id, row.running);
        if (wasRunning !== row.running)
          generations.set(id, ++generationCounter);
        if (wasRunning && !row.running)
          inspect(id, generations.get(id));
      }
    };
    const onMessage = (event) => {
      const data = event.data;
      if (data?.type === "COPIS_DSH_OPEN_SESSION" && typeof data.sessionId === "string" && ctx.sessions.list.getSnapshot().byId?.[data.sessionId]) {
        ctx.uiWorkspace.openSession(data.sessionId);
        getBridge()?.navigate?.("conversations");
      }
      acknowledge();
    };
    const stopList = ctx.sessions.list.subscribe(observe);
    const stopMounted = ctx.sidebarRight.mounted.subscribe(acknowledge);
    host.events.addEventListener("focus", acknowledge);
    host.events.addEventListener("message", onMessage);
    observe();
    acknowledge();
    return () => {
      controller.abort();
      stopList();
      stopMounted();
      host.events.removeEventListener("focus", acknowledge);
      host.events.removeEventListener("message", onMessage);
    };
  });
}

// dsh-plugins/copis-creation-web/src/client.tsx
var jsx_runtime3 = require("react/jsx-runtime");
var CREATION_STYLES_ID = "copis-creation-web-styles";
var WORKSPACE_GROUP_CHAT = { id: "group-chat", label: "群聊协作", icon: UsersRound, view: "group-chat" };
var SIDEBAR_MENU_ITEMS = [
  { id: "knowledge", label: "知识库", icon: BookOpen, view: "knowledge" },
  { id: "fund-stock", label: "我的投资", icon: TrendingUp, view: "fund-stock" }
];
var CREATION_UI_CSS = `
  [class*="_logoRow"],
  [class*="logoRow"],
  [class*="_localBuildBrand"],
  [class*="localBuildBrand"] {
    display: none !important;
  }

  /* 仅隐藏 DSH 欢迎标题右侧的预览版徽标。 */
  .pXSMma_titleGroup > .pXSMma_previewBadge {
    display: none !important;
  }

  /* 侧边栏容器背景：对齐 Agent 模式 (hsl(var(--muted))) */
  .copis-creation-sidebar,
  .hHd-Xa_root,
  [class*="SidebarRoot_root"],
  [class*="SidebarRoot"],
  [class*="_sidebarCol"],
  [class*="sidebarCol"],
  aside.copis-creation-sidebar {
    background: var(--dsw-specific-sidebar-fill, hsl(0 0% 96.1%)) !important;
  }
  body[data-ds-dark-theme] .copis-creation-sidebar,
  body[data-ds-dark-theme] .hHd-Xa_root,
  body[data-ds-dark-theme] [class*="SidebarRoot_root"],
  body[data-ds-dark-theme] [class*="SidebarRoot"],
  body[data-ds-dark-theme] [class*="_sidebarCol"],
  body[data-ds-dark-theme] [class*="sidebarCol"],
  body[data-ds-dark-theme] aside.copis-creation-sidebar {
    background: var(--dsw-specific-sidebar-fill, hsl(0 0% 17%)) !important;
  }

  /* 隐藏 DSH 原生侧栏中遗留的旧版静态菜单（无 data-copis-placement），只保留 copis-creation-web 插件动态挂载的导航菜单 */
  .copis-menu-section:not([data-copis-placement="before-workspaces"]),
  .copis-rail-menu-section:not([data-copis-placement="before-workspaces"]) {
    display: none !important;
  }

  .copis-room-section { width: 100%; min-width: 0; margin: 8px 0; }
  .copis-room-heading { display:flex; align-items:center; gap:2px; }
  .copis-room-toggle { flex:1; flex-flow:row nowrap; min-width:0; font-weight:600; }
  .copis-room-action { anchor-name:var(--copis-room-anchor); display:grid; place-items:center; width:26px; height:26px; border:0; border-radius:6px; background:transparent; color:var(--dsw-alias-label-secondary,currentColor); cursor:pointer; }
  .copis-room-action:disabled { opacity:.5; cursor:default; }
  .copis-room-action svg { width:15px; height:15px; }
  .copis-room-action-menu {
    position:fixed; position-anchor:var(--copis-room-anchor); inset:auto; top:anchor(bottom); right:anchor(right);
    position-try-fallbacks:flip-block; margin:5px 0; width:158px; padding:4px; box-sizing:border-box;
    background: var(--dsw-alias-bg-base, #ffffff);
    color:var(--dsw-alias-label-primary,#242832);
    border:1px solid color-mix(in srgb,currentColor 14%,transparent); border-radius:9px; box-shadow:0 6px 18px #0002;
  }
  body[data-ds-dark-theme] .copis-room-action-menu { color:var(--dsw-alias-label-primary,#e6eaf0); }
  .copis-room-action-menu button { display:flex; align-items:center; gap:10px; width:100%; padding:9px 10px; border:0; border-radius:6px; background:transparent; color:inherit; font:inherit; font-size:13px; cursor:pointer; }
  .copis-room-action-menu button:is(:hover,:focus-visible) { color:var(--creation-ui-primary); background:var(--creation-ui-primary-background); }
  .copis-room-action-menu svg { width:15px; height:15px; }
  .copis-room-sr-only { position:absolute; width:1px; height:1px; padding:0; margin:-1px; overflow:hidden; clip:rect(0,0,0,0); white-space:nowrap; border:0; }
  .copis-menu-item > .copis-room-unread-slot { display:flex; flex:0 0 8px; width:8px; height:8px; align-items:center; justify-content:center; }
  .copis-room-unread-dot { display:block; flex:0 0 6px; width:6px; height:6px; border-radius:50%; background:var(--creation-ui-primary, #6c00cc); }
  .copis-workspace-group-entry { position:relative; }
  .copis-workspace-group-entry > .copis-room-unread-dot { position:absolute; top:3px; right:3px; }
  .copis-room-children { margin-block-start:6px; padding-inline-start:16px; min-width:0; }
  .copis-room-row { display:grid; grid-template-columns:minmax(0,1fr) 26px; align-items:center; border-radius:7px; }
  .copis-room-row > .copis-menu-item span { min-width:0; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; }
  .copis-room-more { opacity:0; pointer-events:none; }
  .copis-room-row:is(:hover,:focus-within) .copis-room-more, .copis-room-more[aria-expanded="true"] { opacity:1; pointer-events:auto; }
  @media (hover:none) { .copis-room-more { opacity:1; pointer-events:auto; } }
  .copis-room-children small { display:block; padding:4px 8px; color:var(--dsw-alias-label-secondary,currentColor); }
  .copis-workspace-group-entry { margin: 8px 0; }
  .copis-workspace-group-entry.copis-rail-menu-item { margin-inline: auto; }

  .copis-menu-section {
    box-sizing: border-box;
    display: grid;
    flex: none;
    gap: 0;
    width: 100%;
    margin: 0 0 8px;
    padding: 0 2px;
  }

  .copis-menu-item {
    appearance: none;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-height: 31px;
    padding: 5px 8px;
    border: none;
    border-radius: 7px;
    background: transparent;
    color: var(--dsw-alias-label-primary, inherit);
    font-weight: 400;
    line-height: 1.25;
    font-size: 14px;
    text-align: left;
    cursor: pointer;
    transition: background-color 120ms ease, color 120ms ease;
    user-select: none;
  }

  .copis-menu-item:hover:where(:not(.copis-room-toggle, [data-copis-menu-id], .copis-settings-entry)),
  .copis-menu-item:focus-visible,
  .copis-menu-item[data-active="true"],
  .copis-rail-menu-item:hover:where(:not(.copis-workspace-group-entry, [data-copis-menu-id], .copis-settings-entry)),
  .copis-rail-menu-item:focus-visible,
  .copis-rail-menu-item[data-active="true"] {
    background: var(--creation-ui-primary-background, rgba(108, 0, 204, 0.15));
    color: var(--creation-ui-primary, #6c00cc);
  }

  /* 功能项悬停与 DSH 原生菜单使用同一底色；选中态仍使用创造模式强调色。 */
  :is(.copis-menu-item, .copis-rail-menu-item)[data-copis-menu-id]:hover:not([data-active="true"]),
  :is(.copis-menu-item, .copis-rail-menu-item).copis-settings-entry:hover {
    background: var(--dsw-alias-interactive-bg-hover);
    color: var(--dsw-alias-label-primary, inherit);
  }

  .copis-menu-item[data-active="true"] {
    font-weight: 600;
  }

  /* 群行只在父容器绘制一次底色，群名与更多按钮仍是两个独立点击区。 */
  .copis-room-heading .copis-room-toggle:focus-visible,
  .copis-room-heading .copis-room-action:enabled:is(:hover,:focus-visible,[aria-expanded="true"]),
  .copis-rail-menu-item.copis-workspace-group-entry:is(:focus-visible,[data-active="true"]),
  .copis-room-row:is(:hover,:focus-within,:has(.copis-room-more[aria-expanded="true"])) {
    background: var(--dsw-alias-interactive-bg-hover, rgba(255, 255, 255, 0.1));
    color: var(--dsw-alias-label-primary, currentColor);
  }
  .copis-room-row > .copis-menu-item {
    background: transparent;
    color: var(--dsw-alias-label-primary, inherit);
  }
  .copis-room-row > .copis-menu-item[data-active="true"] { font-weight:500; }

  .copis-menu-item svg {
    flex: none;
    width: 15px;
    height: 15px;
    color: var(--dsw-alias-label-secondary, #90939e);
  }

  .copis-menu-item[data-active="true"] svg {
    color: #ffffff !important;
  }

  .copis-menu-item > span {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .copis-assistant-recommendation {
    display: inline-block;
    margin-inline-start: 6px;
    padding: 2px 6px;
    border-radius: 999px;
    background: var(--creation-ui-primary-background, rgba(108, 0, 204, 0.15));
    color: var(--creation-ui-primary, #6c00cc);
    font-size: 10px;
    font-weight: 600;
    vertical-align: middle;
    transform: translateY(-2px);
  }

  .copis-rail-menu-section {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    width: 100%;
    margin-bottom: 8px;
  }

  .copis-rail-menu-item {
    appearance: none;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    border: none;
    border-radius: 7px;
    background: transparent;
    color: var(--dsw-alias-label-secondary, #71717a);
    cursor: pointer;
    transition: background-color 120ms ease, color 120ms ease;
  }

  .copis-rail-menu-item svg {
    width: 16px;
    height: 16px;
  }

  button[class*="_newSession"],
  button[class*="newSession"] {
    border-radius: 7px !important;
    font-size: 14px !important;
    background: rgba(255, 255, 255, 0.05) !important;
    border: 1px solid rgba(255, 255, 255, 0.08) !important;
    color: #f1f5f9 !important;
    transition: all 120ms ease !important;
  }
  button[class*="_newSession"]:hover,
  button[class*="newSession"]:hover {
    background: rgba(255, 255, 255, 0.09) !important;
    border-color: rgba(255, 255, 255, 0.14) !important;
  }

  [class*="sessionRow"],
  [class*="SessionRow"] {
    border-radius: 7px !important;
    font-size: 14px !important;
    transition: all 120ms ease !important;
  }
  [class*="sessionRow"]:hover,
  [class*="SessionRow"]:hover {
    background: rgba(255, 255, 255, 0.04) !important;
  }
  /* WorkBuddy 浅灰/曜石微高光卡片会话行选中态，彻底去除紫色 */
  .copis-room-row:has(> .copis-menu-item[data-active="true"]),
  .YDXeBa_sessionRow.YDXeBa_selected,
  .YDXeBa_searchResultRow.YDXeBa_selected,
  .YDXeBa_projectRow.active,
  [class*="sessionRow"][class*="selected"],
  [class*="searchResultRow"][class*="selected"],
  [class*="projectRow"][class*="active"],
  [class*="sessionRow"][data-selected="true"],
  [class*="SessionRow"][data-selected="true"] {
    background: var(--dsw-alias-interactive-bg-hover, rgba(255, 255, 255, 0.1)) !important;
    color: var(--dsw-alias-label-primary, #ffffff) !important;
    font-weight: 500 !important;
  }
  .YDXeBa_sessionRow.YDXeBa_selected *,
  [class*="sessionRow"][class*="selected"] * {
    color: var(--dsw-alias-label-primary, #ffffff) !important;
  }
  .YDXeBa_sessionRow.YDXeBa_selected [class*="date"],
  .YDXeBa_sessionRow.YDXeBa_selected [class*="time"],
  [class*="sessionRow"][class*="selected"] [class*="date"],
  [class*="sessionRow"][class*="selected"] [class*="time"],
  [class*="sessionRow"][class*="selected"] span:last-child {
    color: #a1a1aa !important;
  }
  .copis-room-row > .copis-menu-item[data-active="true"] svg,
  [class*="sessionRow"][class*="selected"] svg,
  [class*="searchResultRow"][class*="selected"] svg,
  [class*="projectRow"][class*="active"] svg {
    color: var(--dsw-alias-label-secondary, #d4d4d8) !important;
  }
  /* 侧栏工作区目录/项目图标：全部对齐 WorkBuddy 浅银灰色，绝不显示亮紫色 */
  .YDXeBa_projectRow svg,
  [class*="projectRow"] svg,
  [class*="workspaceRow"] svg {
    color: #a1a1aa !important;
  }

  /* WorkBuddy 风格顶部 Tab 导航（对话 / 轨迹）：纯净白色文字与白色指示条 */
  .wSkVaW_tab,
  [class*="wSkVaW_tab"],
  [class*="_tab"][role="tab"] {
    color: #94a3b8 !important;
    font-weight: 500 !important;
    transition: color 120ms ease !important;
  }
  .wSkVaW_tab:hover,
  [class*="wSkVaW_tab"]:hover,
  [class*="_tab"][role="tab"]:hover {
    color: #cbd5e1 !important;
  }
  .wSkVaW_tabActive,
  [class*="wSkVaW_tabActive"],
  [class*="_tabActive"],
  button[role="tab"][aria-selected="true"],
  [class*="tab"][class*="active"],
  [class*="tab"][data-active="true"] {
    color: #ffffff !important;
    font-weight: 600 !important;
  }
  .wSkVaW_tabActive:after,
  [class*="wSkVaW_tabActive"]:after,
  [class*="_tabActive"]:after,
  button[role="tab"][aria-selected="true"]:after,
  [class*="tab"][class*="active"]:after,
  [class*="tab"][data-active="true"]:after {
    background: #ffffff !important;
    height: 2px !important;
    border-radius: 1px !important;
  }

  /* WorkBuddy 菜单徽标样式：全灰阶轻量微胶囊 */
  .copis-menu-badge {
    margin-left: auto;
    padding: 1px 6px;
    border-radius: 4px;
    font-size: 10px;
    font-weight: 500;
    letter-spacing: 0.02em;
    background: rgba(255, 255, 255, 0.08);
    color: #d4d4d8;
    border: 1px solid rgba(255, 255, 255, 0.08);
    flex: none;
    line-height: 14px;
  }
  .copis-menu-badge-beta {
    background: rgba(255, 255, 255, 0.08);
    color: #d4d4d8;
    border-color: rgba(255, 255, 255, 0.08);
  }
  .copis-menu-badge-flexible {
    background: rgba(255, 255, 255, 0.06);
    color: #a1a1aa;
    border-color: rgba(255, 255, 255, 0.06);
  }

  /* 优雅紫色半透明毛玻璃 Composer 输入胶囊卡片（背景更深，紫色更淡内敛） */
  [class*="uV2eYG_card"],
  [class*="_card"][class*="composer"] {
    border-radius: 20px !important;
    background: color-mix(in srgb, var(--creation-ui-primary, #a855f7) 7%, rgba(16, 17, 24, 0.90)) !important;
    -webkit-backdrop-filter: blur(24px) !important;
    backdrop-filter: blur(24px) !important;
    border: 1px solid color-mix(in srgb, var(--creation-ui-primary, #a855f7) 12%, rgba(255, 255, 255, 0.08)) !important;
    box-shadow: 0 16px 40px -8px rgba(0, 0, 0, 0.6), 0 0 20px -4px color-mix(in srgb, var(--creation-ui-primary, #a855f7) 8%, transparent), inset 0 1px 0 rgba(255, 255, 255, 0.08) !important;
    margin-bottom: 16px !important;
    padding-top: 10px !important;
  }

  body:not([data-ds-dark-theme]) [class*="uV2eYG_card"],
  body:not([data-ds-dark-theme]) [class*="_card"][class*="composer"] {
    background: color-mix(in srgb, var(--creation-ui-primary, #6c00cc) 4%, rgba(255, 255, 255, 0.88)) !important;
    border: 1px solid color-mix(in srgb, var(--creation-ui-primary, #6c00cc) 10%, rgba(0, 0, 0, 0.08)) !important;
    box-shadow: 0 16px 36px -8px rgba(0, 0, 0, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.8) !important;
  }

  [class*="uV2eYG_input"] {
    color: #f1f5f9 !important;
    font-size: 13.5px !important;
    line-height: 22px !important;
  }

  [class*="uV2eYG_placeholder"] {
    color: #64748b !important;
    font-size: 13.5px !important;
  }

  /* 同一个原生视图也用于 DSH 首页；仅在网页右侧的浅色分栏提高输入区对比度。 */
  html[data-copis-browser-pane] body:not([data-ds-dark-theme]) .uV2eYG_input {
    color: var(--dsw-alias-label-primary, #1f2937) !important;
  }
  html[data-copis-browser-pane] body:not([data-ds-dark-theme]) .uV2eYG_placeholder {
    color: var(--dsw-alias-label-secondary, #475569) !important;
  }

  [class*="uV2eYG_add"] {
    background: rgba(255, 255, 255, 0.05) !important;
    border: 1px solid rgba(255, 255, 255, 0.08) !important;
    border-radius: 9999px !important;
    color: #cbd5e1 !important;
  }

  [class*="uV2eYG_add"]:hover {
    background: rgba(255, 255, 255, 0.09) !important;
    color: #ffffff !important;
  }

  [class*="uV2eYG_select"] {
    background-color: rgba(255, 255, 255, 0.05) !important;
    border: 1px solid rgba(255, 255, 255, 0.08) !important;
    border-radius: 9999px !important;
    color: #e2e8f0 !important;
    font-size: 12px !important;
    padding: 0 20px 0 10px !important;
  }

  [class*="uV2eYG_select"]:hover {
    background-color: rgba(255, 255, 255, 0.09) !important;
  }

  /* WorkBuddy 浅曜石灰极简发送按钮，彻底消除红色与亮紫色 */
  [class*="uV2eYG_primary"],
  button[class*="uV2eYG_primary"],
  [class*="composer"] button[type="submit"] {
    border-radius: 9999px !important;
    background: #3f414a !important; /* fallback token: var(--ui-primary) */
    color: #f1f5f9 !important;
    border: 1px solid rgba(255, 255, 255, 0.14) !important;
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.25) !important;
    transition: transform 120ms ease, background-color 120ms ease, border-color 120ms ease !important;
  }

  [class*="uV2eYG_primary"]:hover:not(:disabled),
  button[class*="uV2eYG_primary"]:hover:not(:disabled),
  [class*="composer"] button[type="submit"]:hover:not(:disabled) {
    background: #4d505a !important;
    border-color: rgba(255, 255, 255, 0.24) !important;
    color: #ffffff !important;
    transform: scale(1.05) !important;
  }

  [class*="uV2eYG_primary"]:disabled,
  button[class*="uV2eYG_primary"]:disabled,
  [class*="composer"] button[type="submit"]:disabled {
    background: rgba(255, 255, 255, 0.06) !important;
    color: rgba(255, 255, 255, 0.25) !important;
    border: 1px solid rgba(255, 255, 255, 0.05) !important;
    box-shadow: none !important;
    cursor: not-allowed !important;
    transform: none !important;
  }

  [class*="uV2eYG_root"]::after {
    content: "内容由 AI 生成，请核实重要信息";
    display: block;
    margin-top: 6px;
    font-size: 11px;
    color: rgba(148, 163, 184, 0.6);
    text-align: center;
    user-select: none;
  }

  /* 页面视口与对话容器：彻底消除横向多余滚动条与 hover 闪烁 */
  html,
  body,
  [class*="_centerCol"],
  [class*="centerCol"],
  [class*="_frame"],
  [class*="frame"],
  [data-view="conversation"],
  main,
  [class*="uV2eYG_root"] {
    overflow-x: clip !important;
    max-width: 100% !important;
  }

  /* 强制屏蔽页面与卡片底部的横向多余滚动条 */
  html::-webkit-scrollbar:horizontal,
  body::-webkit-scrollbar:horizontal,
  [class*="_centerCol"]::-webkit-scrollbar:horizontal,
  [class*="centerCol"]::-webkit-scrollbar:horizontal,
  [class*="uV2eYG_root"]::-webkit-scrollbar:horizontal,
  [class*="uV2eYG_card"]::-webkit-scrollbar:horizontal,
  [class*="uV2eYG_row"]::-webkit-scrollbar:horizontal {
    display: none !important;
    height: 0 !important;
    width: 0 !important;
  }

  /* 上下文用量圆环（ContextMeter）与底部工具按钮悬浮 Tooltip 定位边界防溢出保护 */
  [class*="JObwrW_root"] {
    overflow: visible !important;
  }

  [class*="JObwrW_root"] [role="tooltip"],
  [class*="JObwrW_root"] [class*="tooltip"],
  [class*="JObwrW_root"] [class*="Tooltip"] {
    right: 0 !important;
    left: auto !important;
    max-width: 240px !important;
    white-space: nowrap !important;
    pointer-events: none !important;
  }

  /* 全局 Tooltip 浮层尺寸保护：避免绝对定位或动画帧撑大视口底部 */
  [role="tooltip"],
  [class*="tooltip"],
  [class*="Tooltip"] {
    max-width: calc(100vw - 32px) !important;
    word-break: break-word !important;
    pointer-events: none !important;
  }

  /* 当 Copis 子视图（规划/记忆/知识库/专家团队等）激活时：
     1. 彻底隐藏 DSH 原生中间对话区、欢迎屏、输入区与右侧详情栏；
     2. 强制 DSH 外层 Frame 与侧边栏独占整个 WebContentsView 视口 (100%)；
     3. 强制 DSH 侧边栏保持展开宽态 (Wide)，严禁误折叠为窄 Rail。 */
  body.copis-subview-active [class*="_centerCol"],
  body.copis-subview-active [class*="centerCol"],
  body.copis-subview-active [class*="_detailsCol"],
  body.copis-subview-active [class*="detailsCol"],
  body.copis-subview-active [class*="_handle"],
  body.copis-subview-active [class*="handle"],
  body.copis-subview-active [data-view="conversation"],
  body.copis-subview-active main {
    display: none !important;
    width: 0 !important;
    min-width: 0 !important;
    max-width: 0 !important;
    height: 0 !important;
    overflow: hidden !important;
    visibility: hidden !important;
    pointer-events: none !important;
  }

  body.copis-subview-active [class*="_frame"],
  body.copis-subview-active [class*="frame"] {
    display: flex !important;
    grid-template-columns: 100% !important;
    width: 100% !important;
    height: 100% !important;
  }

  body.copis-subview-active [class*="_sidebarCol"],
  body.copis-subview-active [class*="sidebarCol"] {
    display: flex !important;
    flex: 1 1 100% !important;
    width: 100% !important;
    max-width: 100% !important;
    height: 100% !important;
    border-right: none !important;
  }

  /* RC2 侧栏根节点为 div，覆盖原生抽屉保留的 48px 宽度差。 */
  body.copis-subview-active :is(.copis-creation-sidebar, .hHd-Xa_root, [class*="SidebarRoot_root"]) {
    box-sizing: border-box;
    width: 100% !important;
    padding: 6px var(--dsh-sidebar-inline-padding, 12px) !important;
  }

  /* 当子视图激活时，原「新会话」按钮无缝切换为「返回会话」按钮（WorkBuddy 浅灰质感） */
  body.copis-subview-active button[class*="_newSession"],
  body.copis-subview-active button[class*="newSession"] {
    display: flex !important;
    align-items: center !important;
    width: 100% !important;
    height: 36px !important;
    margin: 0 0 12px !important;
    padding: 0 12px !important;
    gap: 8px !important;
    background: rgba(255, 255, 255, 0.08) !important; /* fallback token: var(--creation-ui-primary-background) */
    color: #ffffff !important;
    border: 1px solid rgba(255, 255, 255, 0.14) !important;
    border-radius: 7px !important;
    align-self: stretch !important;
    cursor: pointer !important;
    transition: background-color 150ms ease, border-color 150ms ease !important;
    box-sizing: border-box !important;
  }

  body.copis-subview-active button[class*="_newSession"]:hover,
  body.copis-subview-active button[class*="newSession"]:hover {
    background: rgba(255, 255, 255, 0.12) !important;
    border-color: rgba(255, 255, 255, 0.22) !important;
  }

  /* 隐藏原「新建会话」图标 */
  body.copis-subview-active button[class*="_newSession"] svg,
  body.copis-subview-active button[class*="newSession"] svg {
    display: none !important;
  }

  /* 注入返回会话矢量箭头图标（仅作用于外层 button 前缀） */
  body.copis-subview-active button[class*="_newSession"]::before,
  body.copis-subview-active button[class*="newSession"]::before {
    content: "" !important;
    display: inline-block !important;
    width: 15px !important;
    height: 15px !important;
    flex: none !important;
    background-color: currentColor !important;
    -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m12 19-7-7 7-7'/%3E%3Cpath d='M19 12H5'/%3E%3C/svg%3E") no-repeat center / contain !important;
    mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m12 19-7-7 7-7'/%3E%3Cpath d='M19 12H5'/%3E%3C/svg%3E") no-repeat center / contain !important;
  }

  /* 隐藏原「新会话」文字，替换为「返回会话」，确保内部 label 绝不带多余边框、背景或伪类箭头 */
  body.copis-subview-active [class*="newSessionLabel"],
  body.copis-subview-active [class*="_newSessionLabel"] {
    font-size: 0 !important;
    max-width: none !important;
    opacity: 1 !important;
    display: inline-flex !important;
    align-items: center !important;
    flex: 1 1 auto !important;
    min-width: 0 !important;
    overflow: hidden !important;
    border: none !important;
    background: transparent !important;
    padding: 0 !important;
    margin: 0 !important;
    height: auto !important;
    color: currentColor !important;
    box-shadow: none !important;
  }

  body.copis-subview-active [class*="newSessionLabel"]::before,
  body.copis-subview-active [class*="_newSessionLabel"]::before {
    content: none !important;
    display: none !important;
  }

  /* 只在文字节点生成标签，避免 RC2 的 LabelMask 再生成一次。 */
  body.copis-subview-active [class*="newSessionLabel"]:not([class*="newSessionLabelMask"])::after {
    content: "返回会话" !important;
    font-size: 14px !important;
    font-weight: 600 !important;
    line-height: 20px !important;
    color: currentColor !important;
    white-space: nowrap !important;
    border: none !important;
    background: transparent !important;
    padding: 0 !important;
    margin: 0 !important;
  }

  /* 在按钮最右侧展示精致的 Esc 快捷键胶囊（仅作用于外层 button 自身） */
  body.copis-subview-active button[class*="_newSession"]::after,
  body.copis-subview-active button[class*="newSession"]::after {
    content: "Esc" !important;
    margin-left: auto !important;
    font-size: 10px !important;
    font-weight: 500 !important;
    font-family: ui-monospace, monospace !important;
    line-height: 1 !important;
    padding: 2px 5px !important;
    border-radius: 4px !important;
    border: 1px solid currentColor !important;
    opacity: 0.7 !important;
    background: transparent !important;
    color: currentColor !important;
    flex: none !important;
  }

  body.copis-subview-active [class*="_regionArea"],
  body.copis-subview-active [class*="regionArea"] {
    display: flex !important;
    flex-direction: column !important;
    margin-left: -4px !important;
    margin-right: calc(-1 * var(--dsh-sidebar-inline-padding, 12px)) !important;
    padding-left: 4px !important;
  }

  /* 确保侧边栏工作区顶栏未展开搜索时，搜索按钮与操作按钮完整呈现，防止被 flex 压缩或裁剪 */
  [class*="sectionHeader"] {
    display: flex !important;
    align-items: center !important;
  }
  [class*="searchSlot"]:not([class*="searchSlotExpanded"]):not([class*="_searchSlotExpanded"]) {
    display: flex !important;
    min-width: 28px !important;
    max-width: 28px !important;
    flex: 0 0 28px !important;
    margin-left: auto !important;
    opacity: 1 !important;
    visibility: visible !important;
  }
  [class*="searchSlot"]:not([class*="searchSlotExpanded"]):not([class*="_searchSlotExpanded"]) [class*="search"] {
    display: flex !important;
    width: 28px !important;
    height: 28px !important;
  }
  [class*="searchSlot"]:not([class*="searchSlotExpanded"]):not([class*="_searchSlotExpanded"]) [class*="searchButton"] {
    display: inline-flex !important;
    width: 28px !important;
    height: 28px !important;
  }
  [class*="headerActions"]:not([class*="headerActionsHidden"]):not([class*="_headerActionsHidden"]) {
    display: flex !important;
    align-items: center !important;
    gap: 4px !important;
    min-width: 60px !important;
    max-width: none !important;
    flex: 0 0 auto !important;
    opacity: 1 !important;
    visibility: visible !important;
  }

  body.copis-subview-active .copis-menu-section {
    display: grid !important;
  }

  body.copis-subview-active [class*="_footArea"],
  body.copis-subview-active [class*="footArea"] {
    align-items: stretch !important;
  }

  /* 隐藏顶部右上角原生的 session-log-download 及任何 Agent 模式切换按钮 */
  button[class*="sessionLogButton"],
  button[title*="返回 Agent 模式"],
  button[title*="返回Agent 模式"],
  button[aria-label*="返回 Agent 模式"],
  button[aria-label*="返回Agent 模式"],
  [data-slot-id="session-log-download"] {
    display: none !important;
  }

  /* 搜索浮层全局遮罩与弹窗：保持底层 DSH 视图完全可见，绝不触发全黑全白 */
`;
function installCreationStyles() {
  if (typeof document === "undefined")
    return;
  if (document.getElementById(CREATION_STYLES_ID))
    return;
  const style = document.createElement("style");
  style.id = CREATION_STYLES_ID;
  style.textContent = CREATION_UI_CSS;
  document.head.appendChild(style);
}
function sendNavigation(view, tab) {
  if (view && view !== "conversations") {
    document.body?.classList.add("copis-subview-active");
    document.documentElement?.classList.add("copis-subview-active");
  } else {
    document.body?.classList.remove("copis-subview-active");
    document.documentElement?.classList.remove("copis-subview-active");
  }
  if (view === "settings") {
    if (window.copisBridge?.openSettings) {
      window.copisBridge.openSettings();
      return;
    }
    window.postMessage({ type: "COPIS_OPEN_SETTINGS" }, "*");
    return;
  }
  if (window.copisBridge?.navigate) {
    window.copisBridge.navigate(view, tab);
    return;
  }
  window.postMessage({ type: "COPIS_NAVIGATE", view, tab }, "*");
}
function requestRoomDirectory(tab) {
  if (window.copisBridge?.navigate)
    window.copisBridge.navigate("group-chat", tab);
  else
    window.postMessage({ type: "COPIS_NAVIGATE", view: "group-chat", tab }, "*");
}
function attachSidebarMenu(element) {
  const sidebar = element.closest('[class*="_root"]') ?? element.closest('[class*="SidebarRoot"]') ?? element.closest('[class*="_sidebarCol"], [class*="sidebarCol"]') ?? element.closest("aside");
  if (!sidebar)
    return null;
  sidebar.classList.add("copis-creation-sidebar");
  const legacySections = sidebar.querySelectorAll('.copis-menu-section:not([data-copis-placement="before-workspaces"]), .copis-rail-menu-section:not([data-copis-placement="before-workspaces"])');
  legacySections.forEach((el) => el.remove());
  const target = sidebar.querySelector('[class*="_regionArea"], [class*="regionArea"]') ?? sidebar.querySelector('button[class*="_newSession"], button[class*="newSession"]');
  if (!target?.parentElement)
    return null;
  const host = document.createElement("div");
  host.style.display = "contents";
  if (target.parentElement.matches('[class*="_scrollArea"]') && target.matches('[class*="regionArea"]')) {
    target.prepend(host);
  } else {
    target.before(host);
  }
  const afterWorkspaces = document.createElement("div");
  afterWorkspaces.dataset.copisPlacement = "after-workspaces";
  if (target.parentElement.matches('[class*="_scrollArea"]')) {
    afterWorkspaces.style.gridArea = "-1 / 2";
  }
  target.after(afterWorkspaces);
  return { before: host, after: afterWorkspaces };
}
var cachedCordisContext = null;
function CreationSidebarNavigation(props) {
  const [activeView, setActiveView] = import_react5.useState("conversations");
  const rootRef = import_react5.useRef(null);
  const [menuHost, setMenuHost] = import_react5.useState(null);
  const isSubviewActive = activeView !== "conversations";
  const effectiveCtx = props.ctx ?? cachedCordisContext;
  const wide = isSubviewActive || Boolean(props.wide) || !props.collapsed && (props.width === undefined || props.width >= 200);
  import_react5.useLayoutEffect(() => {
    const host = rootRef.current && attachSidebarMenu(rootRef.current);
    setMenuHost(host);
    return () => {
      host?.before.remove();
      host?.after.remove();
    };
  }, [props.collapsed, props.wide]);
  import_react5.useLayoutEffect(() => {
    if (isSubviewActive || !wide)
      return;
    const anchor = rootRef.current;
    const sidebar = anchor?.closest('[class*="_sidebarCol"]') ?? anchor?.closest(".copis-creation-sidebar");
    if (!sidebar)
      return;
    let lastWidth = 0;
    const reportWidth = () => {
      if (document.body.classList.contains("copis-subview-active") || sidebar.closest("[data-sidebar-drawer], [data-sidebar-collapsed]"))
        return;
      const width = Math.round(sidebar.getBoundingClientRect().width);
      if (width === lastWidth || !isDshExpandedSidebarWidth(width))
        return;
      lastWidth = width;
      window.copisBridge?.reportSidebarInfo?.({ width, wide: true });
    };
    const observer = typeof window.ResizeObserver !== "undefined" ? new window.ResizeObserver(reportWidth) : null;
    observer?.observe(sidebar);
    reportWidth();
    return () => observer?.disconnect();
  }, [isSubviewActive, wide, props.width]);
  import_react5.useEffect(() => {
    const layout = effectiveCtx?.layout;
    if (!isSubviewActive || !layout)
      return;
    const anchor = rootRef.current;
    const frame = anchor?.closest('[class*="_frame"], [data-sidebar-drawer]');
    let requested = false;
    const expandIfCollapsed = () => {
      const collapsed = frame ? frame.hasAttribute("data-sidebar-collapsed") : props.collapsed === true || Boolean(anchor?.closest(".hHd-Xa_collapsed"));
      if (!collapsed) {
        requested = false;
        return;
      }
      if (requested)
        return;
      requested = true;
      layout.toggleSidebar();
    };
    const observer = frame && typeof window.MutationObserver !== "undefined" ? new window.MutationObserver(expandIfCollapsed) : null;
    if (frame)
      observer?.observe(frame, { attributes: true, attributeFilter: ["data-sidebar-collapsed"] });
    expandIfCollapsed();
    return () => observer?.disconnect();
  }, [isSubviewActive, props.collapsed, effectiveCtx]);
  import_react5.useEffect(() => {
    const handleTopButtonClick = (event) => {
      if (!isSubviewActive)
        return;
      const target = event.target;
      const topBtn = target?.closest('button[class*="_newSession"], button[class*="newSession"]');
      if (!topBtn)
        return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      setActiveView("conversations");
      document.body?.classList.remove("copis-subview-active");
      document.documentElement?.classList.remove("copis-subview-active");
      sendNavigation("conversations");
    };
    document.addEventListener("click", handleTopButtonClick, true);
    return () => document.removeEventListener("click", handleTopButtonClick, true);
  }, [isSubviewActive]);
  import_react5.useEffect(() => {
    const topBtn = document.querySelector('button[class*="_newSession"], button[class*="newSession"]');
    if (!topBtn)
      return;
    if (isSubviewActive) {
      topBtn.setAttribute("data-copis-return-button", "true");
      topBtn.setAttribute("title", "返回会话 (Esc)");
      topBtn.setAttribute("aria-label", "返回会话 (Esc)");
    } else {
      topBtn.removeAttribute("data-copis-return-button");
      topBtn.setAttribute("title", "新建会话");
      topBtn.setAttribute("aria-label", "新建会话");
    }
  }, [isSubviewActive]);
  import_react5.useEffect(() => {
    const handleActiveViewMessage = (event) => {
      if (event.data && typeof event.data === "object") {
        const d = event.data;
        if (d.type === "COPIS_ACTIVE_VIEW_CHANGE") {
          if (d.view === "conversations") {
            setActiveView("conversations");
            document.body?.classList.remove("copis-subview-active");
            document.documentElement?.classList.remove("copis-subview-active");
          } else if (d.view) {
            setActiveView(d.view);
            document.body?.classList.add("copis-subview-active");
            document.documentElement?.classList.add("copis-subview-active");
          }
        } else if (d.type === "COPIS_SUBVIEW_CHANGE") {
          if (!d.subview) {
            setActiveView("conversations");
            document.body?.classList.remove("copis-subview-active");
            document.documentElement?.classList.remove("copis-subview-active");
          } else {
            setActiveView(d.subview);
            document.body?.classList.add("copis-subview-active");
            document.documentElement?.classList.add("copis-subview-active");
          }
        }
      }
    };
    window.addEventListener("message", handleActiveViewMessage);
    return () => window.removeEventListener("message", handleActiveViewMessage);
  }, []);
  const selectItem = (item) => {
    if (!item.view)
      return;
    setActiveView(item.view);
    document.body?.classList.add("copis-subview-active");
    document.documentElement?.classList.add("copis-subview-active");
    sendNavigation(item.view, item.tab);
  };
  const itemClass = wide ? "copis-menu-item" : "copis-rail-menu-item";
  const renderMenuItem = (item) => {
    const Icon2 = item.icon;
    return /* @__PURE__ */ jsx_runtime3.jsxs("button", {
      type: "button",
      className: itemClass,
      "data-copis-menu-id": item.id,
      "data-active": item.view === activeView ? "true" : "false",
      "aria-label": item.label,
      title: wide ? undefined : item.label,
      onClick: () => selectItem(item),
      children: [
        /* @__PURE__ */ jsx_runtime3.jsx(Icon2, {
          size: wide ? 16 : 18,
          strokeWidth: 1.8,
          "aria-hidden": "true"
        }),
        wide && /* @__PURE__ */ jsx_runtime3.jsx("span", {
          children: item.label
        })
      ]
    }, item.id);
  };
  const menu = /* @__PURE__ */ jsx_runtime3.jsxs("div", {
    className: wide ? "copis-menu-section" : "copis-rail-menu-section",
    "data-copis-placement": "before-workspaces",
    role: "group",
    "aria-label": "Copis",
    children: [
      /* @__PURE__ */ jsx_runtime3.jsxs("button", {
        type: "button",
        className: itemClass,
        "aria-label": "我的助理",
        title: wide ? undefined : "我的助理",
        "aria-description": wide ? "推荐" : undefined,
        onClick: () => {
          if (window.copisBridge?.navigate)
            window.copisBridge.navigate("bot-mode");
          else
            window.postMessage({ type: "COPIS_NAVIGATE", view: "bot-mode" }, "*");
        },
        children: [
          /* @__PURE__ */ jsx_runtime3.jsx(Bot, {
            size: wide ? 16 : 18,
            strokeWidth: 1.8,
            "aria-hidden": "true"
          }),
          wide && /* @__PURE__ */ jsx_runtime3.jsxs("span", {
            children: [
              "我的助理",
              /* @__PURE__ */ jsx_runtime3.jsx("small", {
                className: "copis-assistant-recommendation",
                children: "推荐"
              })
            ]
          })
        ]
      }),
      SIDEBAR_MENU_ITEMS.map(renderMenuItem),
      /* @__PURE__ */ jsx_runtime3.jsxs("button", {
        type: "button",
        className: `${itemClass} copis-settings-entry`,
        "aria-label": "Copis 设置",
        title: wide ? undefined : "Copis 设置",
        onClick: () => sendNavigation("settings"),
        children: [
          /* @__PURE__ */ jsx_runtime3.jsx(Settings, {
            size: wide ? 16 : 18,
            strokeWidth: 1.8
          }),
          wide && /* @__PURE__ */ jsx_runtime3.jsx("span", {
            children: "Copis 设置"
          })
        ]
      })
    ]
  });
  const groupEntry = /* @__PURE__ */ jsx_runtime3.jsx(SharedRoomSection, {
    wide,
    active: activeView === "group-chat",
    directory: requestRoomDirectory,
    open: (tab) => selectItem({ ...WORKSPACE_GROUP_CHAT, tab })
  });
  return /* @__PURE__ */ jsx_runtime3.jsxs(jsx_runtime3.Fragment, {
    children: [
      /* @__PURE__ */ jsx_runtime3.jsx("span", {
        ref: rootRef,
        hidden: true
      }),
      menuHost ? import_react_dom.createPortal(menu, menuHost.before) : menu,
      menuHost ? import_react_dom.createPortal(groupEntry, menuHost.after) : groupEntry
    ]
  });
}
function CopisShellOverlayManager({ ctx }) {
  import_react5.useEffect(() => {
    const key = "copis.dsh.lastNewSessionRequest";
    let browserInFlight;
    let deferred;
    let disposed = false;
    const report = (id, accepted) => {
      if (!disposed)
        window.copisBridge?.navigate?.("conversations", `dsh-session-${accepted ? "accepted" : "failed"}:${id}`);
    };
    const openBrowserSession = async (id) => {
      try {
        const { sessions } = ctx;
        if (!sessions)
          throw new Error("DSH 会话服务未就绪");
        const sessionId = await sessions.create();
        if (disposed)
          return;
        if (await window.copisBridge?.bindBrowserTool?.(id, sessionId) !== true)
          return report(id, false);
        if (disposed)
          return;
        ctx.uiWorkspace.openSession(sessionId);
        window.sessionStorage.setItem(key, id);
        report(id, true);
      } catch {
        report(id, false);
      } finally {
        browserInFlight = undefined;
        const next = deferred;
        deferred = undefined;
        if (next && !disposed)
          handleMessage(next);
      }
    };
    const handleMessage = (event) => {
      if (event.source && event.source !== window)
        return;
      if (event.data?.type !== "COPIS_DSH_NEW_SESSION")
        return;
      const { requestId: id, bindBrowserTool } = event.data;
      if (typeof id !== "string" || !id || id.length > 128)
        return;
      if (window.sessionStorage.getItem(key) === id)
        return report(id, true);
      if (browserInFlight) {
        if (browserInFlight !== id)
          deferred = event;
        return;
      }
      if (typeof bindBrowserTool === "boolean") {
        if (!bindBrowserTool)
          return report(id, false);
        browserInFlight = id;
        openBrowserSession(id);
        return;
      }
      ctx.uiWorkspace.startSession();
      window.sessionStorage.setItem(key, id);
      report(id, true);
    };
    window.addEventListener("message", handleMessage);
    window.copisBridge?.navigate?.("conversations", "dsh-client-ready");
    return () => {
      disposed = true;
      window.removeEventListener("message", handleMessage);
    };
  }, [ctx]);
  return null;
}
var inject = ["slots", "layout", "sessions", "workspaces", "documentPreviews", "remote.session", "sidebarRight", "uiWorkspace"];
function apply(ctx) {
  cachedCordisContext = ctx;
  console.log("[Copis Creation Web] 客户端插件正在激活...", ctx);
  installCreationStyles();
  ctx.slots.inject("sidebar.footer.action", () => ctx.slots.register({ name: "sidebar.footer.action", id: "copis-creation-sidebar", order: -100 }, (props) => /* @__PURE__ */ jsx_runtime3.jsx(CreationSidebarNavigation, {
    ...props,
    ctx
  })));
  ctx.slots.inject("shell.overlay", () => ctx.slots.register({
    name: "shell.overlay",
    id: "copis-shell-overlay-manager",
    order: 100
  }, () => /* @__PURE__ */ jsx_runtime3.jsx(CopisShellOverlayManager, {
    ctx
  })));
  registerMediaPreview(ctx, () => window.copisBridge);
  registerSessionCompletion(ctx, () => window.copisBridge);
  console.log("[Copis Creation Web] 客户端插件插槽注入完成");
}

    exports.apply = typeof apply !== "undefined" ? apply : undefined;
    exports.inject = typeof inject !== "undefined" ? inject : undefined;
    exports.default = { apply: exports.apply, inject: exports.inject };
    return module.exports;
  }
});
