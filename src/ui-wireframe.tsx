import {
  useRef,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import type { UiData, UiElement } from './types';
import {
  UI_STAGE,
  normalizeUiElements,
  uiChildren,
} from './lib/ui-elements';
import { useUiStageScale, type UiStageView } from './lib/ui-stage';
import { translate as t } from './lib/i18n';

export type UiResizeHandle =
  | 'nw'
  | 'n'
  | 'ne'
  | 'e'
  | 'se'
  | 's'
  | 'sw'
  | 'w';

type ElementRenderContext = {
  elements: UiElement[];
  selectedIds: Set<string>;
  draggedIds: Set<string>;
  editable: boolean;
  dropTargetId: string | null;
  onElementPointerDown?: (
    event: ReactPointerEvent,
    element: UiElement,
  ) => void;
  onResizeStart?: (
    event: ReactPointerEvent,
    element: UiElement,
    handle: UiResizeHandle,
  ) => void;
};

function elementContent(element: UiElement) {
  switch (element.kind) {
    case 'button':
    case 'text':
    case 'input':
      return (
        <span className="ui-el-text">
          {element.text ||
            (element.kind === 'input'
              ? t('输入内容')
              : element.kind === 'button'
                ? t('按钮')
                : t('文本'))}
        </span>
      );
    case 'image':
      return <span className="ui-el-image">{element.text || '▨'}</span>;
    case 'icon':
      return <span className="ui-el-icon">{element.text || '★'}</span>;
    case 'toggle':
      return (
        <span className="ui-el-toggle">
          <i />
        </span>
      );
    case 'chart':
      return (
        <span className="ui-el-chart">
          {[42, 68, 54, 86, 61, 74].map((height, index) => (
            <i key={index} style={{ height: `${height}%` }} />
          ))}
        </span>
      );
    case 'list':
      return (
        <span className="ui-el-list">
          <i />
          <i />
          <i />
        </span>
      );
    case 'divider':
      return null;
    default:
      return null;
  }
}

function ElementBox({
  element,
  context,
  parentLayout,
}: {
  element: UiElement;
  context: ElementRenderContext;
  parentLayout: 'free' | 'row' | 'column';
}) {
  const children = uiChildren(context.elements, element.id);
  const auto = element.layout !== 'free';
  const selected = context.selectedIds.has(element.id);
  const style: CSSProperties = {
    background: element.style.background,
    color: element.style.color,
    border: element.style.borderWidth
      ? `${element.style.borderWidth}px solid ${element.style.borderColor}`
      : 'none',
    borderRadius: element.style.radius,
    opacity: element.style.opacity,
    fontSize: element.style.fontSize,
    fontWeight: element.style.fontWeight,
    textAlign: element.style.align,
    boxSizing: 'border-box',
  };

  if (parentLayout === 'free') {
    style.position = 'absolute';
    style.left = element.x;
    style.top = element.y;
    style.width = element.width;
    style.height = element.height;
  } else {
    style.position = 'relative';
    style.flex = 'none';
    style.width = element.width;
    style.height = element.height;
  }

  if (children.length > 0) {
    if (auto) {
      style.display = 'flex';
      style.flexDirection = element.layout === 'row' ? 'row' : 'column';
      style.gap = element.style.gap;
      style.padding = element.style.padding;
      style.alignItems = element.layout === 'row' ? 'center' : 'stretch';
    }
  } else {
    style.display = 'flex';
    style.alignItems = 'center';
    style.justifyContent =
      element.style.align === 'center'
        ? 'center'
        : element.style.align === 'right'
          ? 'flex-end'
          : 'flex-start';
    style.padding = element.style.padding;
    style.overflow = 'hidden';
  }

  return (
    <div
      className={`ui-el kind-${element.kind} ${
        selected ? 'is-selected' : ''
      } ${context.draggedIds.has(element.id) ? 'is-dragged' : ''} ${
        context.dropTargetId === element.id ? 'is-drop-target' : ''
      }`}
      data-ui-id={element.id}
      data-ui-kind={element.kind}
      style={style}
      onPointerDown={(event) => {
        if (!context.editable) return;
        event.stopPropagation();
        context.onElementPointerDown?.(event, element);
      }}
    >
      {elementContent(element)}
      {children.length > 0 &&
        (auto ? (
          children.map((child) => (
            <ElementBox
              key={child.id}
              element={child}
              context={context}
              parentLayout={element.layout}
            />
          ))
        ) : (
          <div
            className="ui-el-children"
            style={{
              position: 'absolute',
              inset: element.style.padding,
            }}
          >
            {children.map((child) => (
              <ElementBox
                key={child.id}
                element={child}
                context={context}
                parentLayout="free"
              />
            ))}
          </div>
        ))}
      {context.editable &&
        selected &&
        parentLayout === 'free' &&
        (['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const).map(
          (handle) => (
            <span
              key={handle}
              className={`ui-el-handle handle-${handle}`}
              onPointerDown={(event) => {
                event.stopPropagation();
                context.onResizeStart?.(event, element, handle);
              }}
            />
          ),
        )}
    </div>
  );
}

export function UiElementStage({
  elements,
  device,
  selectedIds,
  draggedIds,
  editable = false,
  dropTargetId = null,
  onElementPointerDown,
  onResizeStart,
  onStagePointerDown,
  viewportRef,
  view,
}: {
  elements: UiElement[];
  device: 'desktop' | 'mobile';
  selectedIds?: Set<string>;
  draggedIds?: Set<string>;
  editable?: boolean;
  dropTargetId?: string | null;
  onElementPointerDown?: (
    event: ReactPointerEvent,
    element: UiElement,
  ) => void;
  onResizeStart?: (
    event: ReactPointerEvent,
    element: UiElement,
    handle: UiResizeHandle,
  ) => void;
  onStagePointerDown?: () => void;
  viewportRef?: RefObject<HTMLDivElement | null>;
  view?: UiStageView;
}) {
  const stage = UI_STAGE[device];
  const ownRef = useRef<HTMLDivElement>(null);
  const measured = useUiStageScale(ownRef, stage);
  const activeView = view ?? measured;
  const context: ElementRenderContext = {
    elements,
    selectedIds: selectedIds ?? new Set(),
    draggedIds: draggedIds ?? new Set(),
    editable,
    dropTargetId,
    onElementPointerDown,
    onResizeStart,
  };

  return (
    <div
      className="ui-stage-viewport"
      ref={(element) => {
        ownRef.current = element;
        if (viewportRef) viewportRef.current = element;
      }}
      onPointerDown={() => onStagePointerDown?.()}
    >
      <div
        className="ui-stage"
        style={{
          width: stage.width,
          height: stage.height,
          transform: `translate(${activeView.x}px, ${activeView.y}px) scale(${activeView.scale})`,
        }}
      >
        {uiChildren(elements, null).map((element) => (
          <ElementBox
            key={element.id}
            element={element}
            context={context}
            parentLayout="free"
          />
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 节点预览：有元素树就画舞台，否则保留旧模板线框                        */
/* ------------------------------------------------------------------ */

export function UiWireframe({ data }: { data: UiData }) {
  const style = { '--ui-accent': data.accent } as CSSProperties;
  const elements = normalizeUiElements(data.elements);

  return (
    <div className={`ui-window device-${data.device}`} style={style}>
      <div className="ui-window-bar">
        <span className="ui-dots">
          <i />
          <i />
          <i />
        </span>
        <span className="ui-window-title">{data.title || t('新界面')}</span>
        <span className="ui-window-size">
          {data.device === 'mobile' ? '390 × 780' : '1200 × 720'}
        </span>
      </div>

      {elements.length > 0 ? (
        <UiElementStage elements={elements} device={data.device} />
      ) : (
        <LegacyWireframe data={data} />
      )}
    </div>
  );
}

function LegacyWireframe({ data }: { data: UiData }) {
  return (
    <div className={`ui-wire template-${data.template}`}>
      {data.template !== 'auth' && (
        <aside className="wire-sidebar">
          <span className="wire-logo" />
          <span className="wire-nav active" />
          <span className="wire-nav" />
          <span className="wire-nav" />
          <span className="wire-nav" />
          <span className="wire-nav short" />
        </aside>
      )}

      <div className="wire-content">
        {data.template !== 'auth' && (
          <div className="wire-topbar">
            <span className="wire-page-title" />
            <span className="wire-search" />
            <span className="wire-avatar" />
          </div>
        )}

        {data.template === 'workspace' && (
          <>
            <div className="wire-grid">
              <span />
              <span />
              <span />
            </div>
            <div className="wire-panel wire-chart">
              <i style={{ height: '34%' }} />
              <i style={{ height: '58%' }} />
              <i style={{ height: '44%' }} />
              <i style={{ height: '72%' }} />
              <i style={{ height: '52%' }} />
              <i style={{ height: '86%' }} />
            </div>
            <div className="wire-rows">
              <span />
              <span />
            </div>
          </>
        )}

        {data.template === 'dashboard' && (
          <>
            <div className="wire-metrics">
              <span />
              <span />
              <span />
              <span />
            </div>
            <div className="wire-panel wire-chart">
              <i style={{ height: '48%' }} />
              <i style={{ height: '70%' }} />
              <i style={{ height: '40%' }} />
              <i style={{ height: '84%' }} />
              <i style={{ height: '62%' }} />
              <i style={{ height: '92%' }} />
              <i style={{ height: '56%' }} />
            </div>
            <div className="wire-rows">
              <span />
              <span />
              <span />
            </div>
          </>
        )}

        {data.template === 'list' && (
          <>
            <div className="wire-toolbar">
              <span className="wire-search wide" />
              <span className="wire-button" />
            </div>
            <div className="wire-list">
              <span />
              <span />
              <span />
              <span />
              <span />
            </div>
          </>
        )}

        {data.template === 'auth' && (
          <div className="wire-auth">
            <span className="wire-auth-logo" />
            <strong>{data.title || t('新界面')}</strong>
            <span className="wire-input" />
            <span className="wire-input" />
            <span className="wire-button accent" />
            <small>{t('建立账号 · 找回密码')}</small>
          </div>
        )}

        {data.template === 'settings' && (
          <>
            <div className="wire-settings">
              {[0, 1, 2, 3].map((row) => (
                <div key={row} className="wire-setting-row">
                  <span />
                  <i className="wire-toggle" />
                </div>
              ))}
            </div>
            <div className="wire-panel wire-note">
              <span />
              <span />
              <span />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
