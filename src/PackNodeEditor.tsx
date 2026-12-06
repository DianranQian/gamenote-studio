import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { Boxes, FolderOpen } from 'lucide-react';
import type { AppNode, PackNodeData } from './types';
import { EditorShell } from './EditorShell';
import { useEditorDraft } from './lib/editor-draft';
import { useI18n } from './lib/i18n';
import {
  defaultPackFields,
  packText,
  type PackField,
} from './lib/node-packs';
import { useNodePacks } from './node-pack-store';
import { PackIcon } from './pack-icons';

type PackNodeEditorProps = {
  node: AppNode;
  onChange: (id: string, patch: Record<string, unknown>) => void;
  onClose: () => void;
  active?: boolean;
};

type PackDraft = {
  title: string;
  values: Record<string, unknown>;
};

function isEmptyValue(value: unknown): boolean {
  if (Array.isArray(value)) return value.length === 0;
  return value === undefined || value === null || String(value).trim() === '';
}

/**
 * 声明式节点的通用编辑器。
 *
 * 字段、选项和校验都来自包里的定义；核心只负责把值写回节点。
 * 这样第三方不用写 React 也能得到可用的编辑体验。
 */
export function PackNodeEditor({
  node,
  onChange,
  onClose,
  active = true,
}: PackNodeEditorProps) {
  const { t, lang } = useI18n();
  const { byKey } = useNodePacks();
  const data = node.data as PackNodeData;
  const entry =
    data.packId && data.kind
      ? byKey.get(`${data.packId}:${data.kind}`)
      : undefined;
  const definition = entry?.definition;
  const [errors, setErrors] = useState<Record<string, string>>({});

  const initial = useMemo<PackDraft>(() => {
    const source = node.data as PackNodeData;
    if (!definition) {
      return {
        title: source.title ?? '',
        values: { ...(source.fields ?? {}) },
      };
    }
    return {
      title:
        source.title?.trim() ||
        packText(definition.name, lang) ||
        definition.kind,
      values: {
        ...defaultPackFields(definition),
        ...(source.fields ?? {}),
      },
    };
    // 只在打开这个节点时初始化一次。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [node.id]);

  const { draft, dirty, update } = useEditorDraft(initial);

  const setValue = useCallback(
    (key: string, value: unknown) => {
      setErrors((current) => {
        if (!current[key]) return current;
        const next = { ...current };
        delete next[key];
        return next;
      });
      update((current) => ({
        ...current,
        values: { ...current.values, [key]: value },
      }));
    },
    [setErrors, update],
  );

  const close = useCallback(() => {
    if (dirty && !window.confirm(t('有未保存的修改，确定关闭吗？'))) return;
    onClose();
  }, [dirty, onClose, t]);

  const save = useCallback(() => {
    if (!definition || !entry) return;
    const nextErrors: Record<string, string> = {};
    for (const field of definition.fields) {
      const value = draft.values[field.key];
      if (field.required && isEmptyValue(value)) {
        nextErrors[field.key] = t('这个字段是必填的');
        continue;
      }
      if (field.type === 'number' && !isEmptyValue(value)) {
        if (typeof value !== 'number' || !Number.isFinite(value)) {
          nextErrors[field.key] = t('请填写数字');
          continue;
        }
      }
      if (field.type === 'enum' && !isEmptyValue(value)) {
        if (!field.options?.some((option) => option.value === value)) {
          nextErrors[field.key] = t('请选择一个有效选项');
        }
      }
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      const first = Object.keys(nextErrors)[0];
      window.setTimeout(() => {
        document
          .querySelector<HTMLElement>(
            `.pack-editor [data-pack-field="${first}"]`,
          )
          ?.focus();
      }, 30);
      return;
    }

    onChange(node.id, {
      packId: entry.pack.id,
      kind: definition.kind,
      schemaVersion: definition.schemaVersion,
      title: draft.title.trim() || packText(definition.name, lang),
      fields: draft.values,
    });
    onClose();
  }, [
    definition,
    draft,
    entry,
    lang,
    node.id,
    onChange,
    onClose,
    setErrors,
    t,
  ]);

  if (!entry || !definition) return null;

  const label = packText(definition.name, lang) || definition.kind;

  const renderField = (field: PackField) => {
    const value = draft.values[field.key];
    const error = errors[field.key];
    const fieldLabel = packText(field.label, lang) || field.key;
    const common = {
      'data-pack-field': field.key,
      'aria-label': fieldLabel,
    } as const;

    let control: ReactNode;
    if (field.type === 'boolean') {
      control = (
        <label className="pack-editor-check">
          <input
            {...common}
            type="checkbox"
            checked={value === true}
            onChange={(event) => setValue(field.key, event.target.checked)}
          />
          <span>{fieldLabel}</span>
        </label>
      );
    } else if (field.type === 'longtext') {
      control = (
        <textarea
          {...common}
          rows={4}
          value={String(value ?? '')}
          placeholder={packText(field.placeholder, lang)}
          onChange={(event) => setValue(field.key, event.target.value)}
        />
      );
    } else if (field.type === 'list') {
      const list = Array.isArray(value) ? value : [];
      control = (
        <textarea
          {...common}
          rows={Math.min(6, Math.max(3, list.length + 1))}
          value={list.join('\n')}
          placeholder={packText(field.placeholder, lang)}
          onChange={(event) =>
            setValue(
              field.key,
              event.target.value
                .split('\n')
                .map((item) => item.trim())
                .filter(Boolean),
            )
          }
        />
      );
    } else if (field.type === 'enum') {
      control = (
        <select
          {...common}
          value={String(value ?? '')}
          onChange={(event) => setValue(field.key, event.target.value)}
        >
          {!field.options?.some((option) => option.value === value) && (
            <option value="">{t('未选择')}</option>
          )}
          {field.options?.map((option) => (
            <option key={option.value} value={option.value}>
              {packText(option.label, lang) || option.value}
            </option>
          ))}
        </select>
      );
    } else if (field.type === 'number') {
      control = (
        <input
          {...common}
          type="number"
          value={typeof value === 'number' ? value : ''}
          placeholder={packText(field.placeholder, lang)}
          onChange={(event) =>
            setValue(
              field.key,
              event.target.value === '' ? '' : Number(event.target.value),
            )
          }
        />
      );
    } else {
      control = (
        <input
          {...common}
          type="text"
          value={String(value ?? '')}
          placeholder={
            packText(field.placeholder, lang) ||
            (field.type === 'reference'
              ? t('项目内路径，例如 docs/角色.md')
              : '')
          }
          onChange={(event) => setValue(field.key, event.target.value)}
        />
      );
    }

    if (field.type === 'boolean') {
      return (
        <div
          className={`pack-editor-field pack-editor-field-inline ${
            error ? 'has-error' : ''
          }`.trim()}
          key={field.key}
        >
          {control}
          {field.help && <small>{packText(field.help, lang)}</small>}
          {error && <em className="structured-field-error">{error}</em>}
        </div>
      );
    }

    return (
      <label
        className={`pack-editor-field ${error ? 'has-error' : ''}`.trim()}
        key={field.key}
      >
        <span>
          {fieldLabel}
          {field.required && <em className="pack-editor-required">*</em>}
        </span>
        {control}
        {error ? (
          <em className="structured-field-error">{error}</em>
        ) : field.help ? (
          <small>{packText(field.help, lang)}</small>
        ) : null}
      </label>
    );
  };

  return (
    <EditorShell
      title={t('{label}编辑器', { label })}
      icon={<PackIcon name={definition.icon} size={15} />}
      typeClass="type-game"
      ariaLabel={t('{label}编辑器', { label })}
      source={
        <>
          <FolderOpen size={10} />
          {entry.pack.dir}
        </>
      }
      sourceTitle={entry.pack.dir}
      panelClassName="pack-editor"
      bodyClassName="pack-editor-body"
      footerHint={
        <>
          <Boxes size={11} />
          {entry.pack.id} · v{entry.pack.version}
        </>
      }
      onClose={close}
      onSave={save}
      saveLabel={t('保存')}
      dirty={dirty}
      active={active}
    >
      <label className="pack-editor-field">
        <span>{t('标题')}</span>
        <input
          data-pack-field="title"
          value={draft.title}
          onChange={(event) =>
            update({ title: event.target.value })
          }
        />
      </label>
      {definition.fields.length === 0 ? (
        <p className="pack-editor-empty">
          {t('这个节点还没有字段。可以在包里的 nodes/*.json 中补充。')}
        </p>
      ) : (
        definition.fields.map(renderField)
      )}
    </EditorShell>
  );
}
