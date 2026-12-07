import { useRef, useState } from 'react';
import { ImagePlus } from 'lucide-react';
import type { SheetData, SheetRow, SheetSection } from './types';
import { translate as t } from './lib/i18n';

/* ------------------------------------------------------------------ */
/* 档案卡预览                                                           */
/*                                                                     */
/* 结构化编辑器中间那块：把分区和字段排成一张真正能读的卡，而不是空白。  */
/* 所有文字双击就地修改，改完回车提交；结构（增删分区）留给右侧表单。    */
/* ------------------------------------------------------------------ */

type EditTarget = {
  field: 'title' | 'subtitle' | 'section' | 'label' | 'value';
  sectionId?: string;
  rowId?: string;
  value: string;
};

/** 这些分区是卡片的主心骨，排版上给更强的标题和底色。 */
const KEY_SECTION = /动机|秘密|目标|冲突|线索|指向|结果/;

export function ProfileCanvas({
  data,
  onChange,
  withAvatar = false,
  variant = 'generic',
}: {
  data: SheetData;
  onChange: (patch: Partial<SheetData>) => void;
  /** NPC / 战役这类「有脸」的卡片显示头像槽。 */
  withAvatar?: boolean;
  /** 卡片风格：npc / scene / shot / clue … 只影响配色。 */
  variant?: string;
}) {
  const sections = Array.isArray(data.sections) ? data.sections : [];
  const [editing, setEditing] = useState<EditTarget | null>(null);
  const avatarRef = useRef<HTMLInputElement>(null);

  const patchSections = (next: SheetSection[]) => onChange({ sections: next });

  const updateSection = (sectionId: string, patch: Partial<SheetSection>) =>
    patchSections(
      sections.map((section) =>
        section.id === sectionId ? { ...section, ...patch } : section,
      ),
    );

  const updateRow = (sectionId: string, rowId: string, patch: Partial<SheetRow>) =>
    patchSections(
      sections.map((section) =>
        section.id === sectionId
          ? {
              ...section,
              rows: section.rows.map((row) =>
                row.id === rowId ? { ...row, ...patch } : row,
              ),
            }
          : section,
      ),
    );

  const commit = () => {
    if (!editing) return;
    const value = editing.value;
    if (editing.field === 'title') onChange({ title: value });
    else if (editing.field === 'subtitle') onChange({ subtitle: value });
    else if (editing.field === 'section' && editing.sectionId) {
      updateSection(editing.sectionId, { label: value });
    } else if (editing.sectionId && editing.rowId) {
      updateRow(
        editing.sectionId,
        editing.rowId,
        editing.field === 'label' ? { label: value } : { value },
      );
    }
    setEditing(null);
  };

  const readImage = (file: File) => {
    if (file.size > 2 * 1024 * 1024) {
      window.alert(t('头像请小于 2 MB'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onChange({ avatar: reader.result });
    };
    reader.readAsDataURL(file);
  };

  const onDropAvatar = (event: React.DragEvent) => {
    event.preventDefault();
    const file = [...event.dataTransfer.files].find((item) =>
      item.type.startsWith('image/'),
    );
    if (file) readImage(file);
  };

  const renderInput = () =>
    editing && (
      <input
        className="profile-inline-input"
        autoFocus
        value={editing.value}
        onChange={(event) =>
          setEditing((current) =>
            current ? { ...current, value: event.target.value } : current,
          )
        }
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            commit();
          } else if (event.key === 'Escape') {
            // 只取消这一格的编辑，不关闭整个编辑器。
            event.preventDefault();
            event.stopPropagation();
            setEditing(null);
          }
        }}
      />
    );

  return (
    <div className={`profile-canvas profile-${variant}`}>
      <article className="profile-card">
        <header className="profile-head">
          {withAvatar && (
            <div
              className="profile-avatar"
              onClick={() => avatarRef.current?.click()}
              onDragOver={(event) => event.preventDefault()}
              onDrop={onDropAvatar}
              title={t('点击或拖入头像图片')}
            >
              {data.avatar ? (
                <img src={data.avatar} alt="" draggable={false} />
              ) : (
                <ImagePlus size={20} />
              )}
            </div>
          )}
          <div className="profile-title">
            {editing?.field === 'title' ? (
              renderInput()
            ) : (
              <strong
                onDoubleClick={() =>
                  setEditing({ field: 'title', value: data.title })
                }
              >
                {data.title || t('未命名')}
              </strong>
            )}
            {editing?.field === 'subtitle' ? (
              renderInput()
            ) : (
              <small
                onDoubleClick={() =>
                  setEditing({ field: 'subtitle', value: data.subtitle })
                }
              >
                {data.subtitle || t('双击改副标题')}
              </small>
            )}
            <div className="profile-tags">
              {(data.tags ?? []).map((tag) => (
                <span key={tag}>{tag}</span>
              ))}
            </div>
          </div>
          {withAvatar && (
            <input
              ref={avatarRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) readImage(file);
              }}
            />
          )}
        </header>

        <div className="profile-body">
          {sections.length === 0 && (
            <p className="profile-empty">
              {t('还没有分区，在右侧添加一个。')}
            </p>
          )}
          {sections.map((section) => (
            <section
              className={`profile-section ${
                KEY_SECTION.test(section.label) ? 'is-key' : ''
              }`}
              key={section.id}
            >
              <header>
                {editing?.field === 'section' &&
                editing.sectionId === section.id ? (
                  renderInput()
                ) : (
                  <strong
                    onDoubleClick={() =>
                      setEditing({
                        field: 'section',
                        sectionId: section.id,
                        value: section.label,
                      })
                    }
                  >
                    {section.label}
                  </strong>
                )}
              </header>
              {(section.rows ?? []).map((row) => (
                <div className="profile-row" key={row.id}>
                  {editing?.field === 'label' &&
                  editing.sectionId === section.id &&
                  editing.rowId === row.id ? (
                    renderInput()
                  ) : (
                    <span
                      className="profile-row-label"
                      onDoubleClick={() =>
                        setEditing({
                          field: 'label',
                          sectionId: section.id,
                          rowId: row.id,
                          value: row.label,
                        })
                      }
                    >
                      {row.label}
                    </span>
                  )}
                  {editing?.field === 'value' &&
                  editing.sectionId === section.id &&
                  editing.rowId === row.id ? (
                    renderInput()
                  ) : (
                    <span
                      className="profile-row-value"
                      onDoubleClick={() =>
                        setEditing({
                          field: 'value',
                          sectionId: section.id,
                          rowId: row.id,
                          value: row.value,
                        })
                      }
                    >
                      {row.value || t('双击填写')}
                    </span>
                  )}
                </div>
              ))}
              {section.body && <p className="profile-note">{section.body}</p>}
            </section>
          ))}
        </div>
      </article>
    </div>
  );
}
