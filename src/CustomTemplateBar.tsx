import { useState } from 'react';
import { Plus } from 'lucide-react';
import type { SheetSection } from './types';
import { translate as t } from './lib/i18n';

const CUSTOM_TEMPLATE_KEY = 'gamenote-studio.custom-templates';

type CustomTemplate = {
  id: string;
  name: string;
  sections: SheetSection[];
  /** 模板只存骨架：分区、字段、类型和强调色，不存具体内容。 */
  accent?: string;
};

function loadCustomTemplates(): CustomTemplate[] {
  try {
    const raw = localStorage.getItem(CUSTOM_TEMPLATE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? (parsed as CustomTemplate[]).filter(
          (entry) =>
            entry &&
            typeof entry.id === 'string' &&
            typeof entry.name === 'string' &&
            Array.isArray(entry.sections),
        )
      : [];
  } catch {
    return [];
  }
}

function saveCustomTemplates(list: CustomTemplate[]) {
  try {
    localStorage.setItem(CUSTOM_TEMPLATE_KEY, JSON.stringify(list));
  } catch {
    // 存不下就算了，不影响编辑器。
  }
}

/** 自定义模组的模板条：把常用分区组合存下来，一键复用。 */
export function CustomTemplateBar({
  sections,
  accent,
  onApply,
}: {
  sections: SheetSection[];
  accent?: string;
  onApply: (template: { sections: SheetSection[]; accent?: string }) => void;
}) {
  const [templates, setTemplates] = useState<CustomTemplate[]>(loadCustomTemplates);
  const [name, setName] = useState('');

  const store = () => {
    const trimmed = name.trim();
    if (!trimmed || !sections.length) return;
    const next = [
      ...templates,
      {
        id: `tpl-${crypto.randomUUID()}`,
        name: trimmed,
        sections,
        ...(accent ? { accent } : {}),
      },
    ].slice(-12);
    setTemplates(next);
    saveCustomTemplates(next);
    setName('');
  };

  const cloneSections = (source: SheetSection[]): SheetSection[] =>
    source.map((section) => ({
      ...section,
      id: `section-${crypto.randomUUID()}`,
      rows: section.rows.map((row) => ({
        ...row,
        id: `row-${crypto.randomUUID()}`,
      })),
    }));

  return (
    <div className="custom-template-bar">
      <span className="custom-template-title">{t('我的模板')}</span>
      {templates.map((template) => (
        <span className="custom-template-chip" key={template.id}>
          <button
            type="button"
            onClick={() =>
              onApply({
                sections: cloneSections(template.sections),
                accent: template.accent,
              })
            }
            title={t('{sections} 个分区 · {fields} 个字段', {
              sections: template.sections.length,
              fields: template.sections.reduce(
                (sum, section) => sum + section.rows.length,
                0,
              ),
            })}
          >
            {template.name}
          </button>
          <button
            type="button"
            onClick={() => {
              const next = templates.filter((entry) => entry.id !== template.id);
              setTemplates(next);
              saveCustomTemplates(next);
            }}
            title={t('删除模板')}
          >
            ×
          </button>
        </span>
      ))}
      <input
        value={name}
        placeholder={t('模板名称（只存结构）')}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            store();
          }
        }}
      />
      <button
        type="button"
        className="board-add"
        onClick={store}
        disabled={!sections.length || !name.trim()}
      >
        <Plus size={11} /> {t('存为模板')}
      </button>
    </div>
  );
}

