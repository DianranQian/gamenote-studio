import type { ReactNode } from 'react';

export type StructuredData = Record<string, unknown>;
export type StructuredItem = { id: string };

export type StructuredError = {
  itemId?: string;
  field?: string;
  message: string;
};

export type StructuredSpec = {
  title: string;
  subtitle: string;
  typeClass: string;
  topFields?: (
    data: StructuredData,
    update: (patch: StructuredData) => void,
  ) => ReactNode;
  items: StructuredItem[];
  /** 数据里存这个条目的数组字段名，例如 steps / skills / regions。 */
  itemsKey: string;
  itemLabel: (item: StructuredItem) => string;
  itemMeta?: (item: StructuredItem) => string;
  itemSearch?: (item: StructuredItem) => string;
  addLabel: string;
  emptyLabel: string;
  createItem: () => StructuredItem;
  renderFields: (
    item: StructuredItem,
    update: (patch: StructuredData) => void,
    context: { items: StructuredItem[] },
  ) => ReactNode;
  renderExtras?: (
    data: StructuredData,
    update: (patch: StructuredData) => void,
    context: { items: StructuredItem[]; selected: StructuredItem | null },
  ) => ReactNode;
  /** 删除条目时一并清理引用，例如图节点被删后删掉相关连线。 */
  removeItem?: (data: StructuredData, itemId: string) => StructuredData;
  /** 中间预览里的条目可以直接拖动改坐标。 */
  dragItems?: boolean;
  validate?: (data: StructuredData) => StructuredError[];
};

export function StructuredField({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <label className={`structured-field ${error ? 'has-error' : ''}`.trim()}>
      <span>{label}</span>
      {children}
      {error ? (
        <em className="structured-field-error">{error}</em>
      ) : hint ? (
        <small>{hint}</small>
      ) : null}
    </label>
  );
}

export function StructuredFieldsRow({ children }: { children: ReactNode }) {
  return <div className="structured-fields-row">{children}</div>;
}
