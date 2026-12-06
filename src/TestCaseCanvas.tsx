import { useMemo } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  Download,
  Plus,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { SheetData, TestCaseStatus, TestCaseStep } from './types';
import { translate as t } from './lib/i18n';

/* ------------------------------------------------------------------ */
/* 测试用例画布：就地编辑步骤、预期结果、执行状态与模板                   */
/* ------------------------------------------------------------------ */

const STATUS: {
  id: TestCaseStatus;
  label: string;
  tone: string;
  icon: typeof CheckCircle2;
}[] = [
  { id: 'untested', label: '未测试', tone: 'idle', icon: CircleDashed },
  { id: 'passed', label: '通过', tone: 'pass', icon: CheckCircle2 },
  { id: 'failed', label: '失败', tone: 'fail', icon: XCircle },
  { id: 'blocked', label: '阻塞', tone: 'block', icon: AlertTriangle },
];

const STEP_STATUS: TestCaseStep['status'][] = ['pending', 'passed', 'failed'];

const TEMPLATES: {
  id: string;
  label: string;
  steps: { action: string; expected: string }[];
}[] = [
  {
    id: 'feature',
    label: '功能测试',
    steps: [
      { action: '打开页面', expected: '页面正常显示，没有报错' },
      { action: '点击主按钮', expected: '触发对应操作并给出反馈' },
      { action: '返回上一页', expected: '状态正确保留' },
    ],
  },
  {
    id: 'performance',
    label: '性能测试',
    steps: [
      { action: '进入场景', expected: '首屏加载 < 3 秒' },
      { action: '连续操作 30 秒', expected: '帧率 ≥ 55 FPS' },
      { action: '观察内存', expected: '没有持续增长' },
    ],
  },
  {
    id: 'ui',
    label: 'UI 测试',
    steps: [
      { action: '检查按钮', expected: '可点击，命中区域正确' },
      { action: '悬停 / 聚焦', expected: '样式有明确变化' },
      { action: '缩到窄屏', expected: '布局不重叠、不溢出' },
    ],
  },
  {
    id: 'save',
    label: '存档测试',
    steps: [
      { action: '保存', expected: '文件成功写入项目' },
      { action: '重新打开', expected: '数据与保存前一致' },
      { action: '外部修改文件', expected: '提示冲突而不是覆盖' },
    ],
  },
];

function stepStatusLabel(status: TestCaseStep['status']): string {
  if (status === 'passed') return t('通过');
  if (status === 'failed') return t('失败');
  return t('待测');
}

export function TestCaseCanvas({
  data,
  onChange,
}: {
  data: SheetData;
  onChange: (patch: Partial<SheetData>) => void;
}) {
  const steps = useMemo(() => data.steps ?? [], [data.steps]);
  const status = data.status ?? 'untested';
  const statusMeta = STATUS.find((entry) => entry.id === status) ?? STATUS[0];
  const StatusIcon = statusMeta.icon;
  const passed = steps.filter((step) => step.status === 'passed').length;
  const failed = steps.filter((step) => step.status === 'failed').length;
  const progress = steps.length ? Math.round((passed / steps.length) * 100) : 0;

  const patchSteps = (next: TestCaseStep[]) => onChange({ steps: next });

  const updateStep = (id: string, patch: Partial<TestCaseStep>) =>
    patchSteps(
      steps.map((step) => (step.id === id ? { ...step, ...patch } : step)),
    );

  const addStep = () =>
    patchSteps([
      ...steps,
      {
        id: `step-${crypto.randomUUID()}`,
        action: '',
        expected: '',
        status: 'pending',
      },
    ]);

  const exportCsv = () => {
    const lines = [
      ['步骤', '操作', '预期结果', '状态'].join(','),
      ...steps.map((step, index) =>
        [
          index + 1,
          `"${step.action.replace(/"/g, '""')}"`,
          `"${step.expected.replace(/"/g, '""')}"`,
          stepStatusLabel(step.status),
        ].join(','),
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${data.title || 'testcase'}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="testcase-canvas">
      <div className="testcase-head">
        <input
          className="testcase-title"
          value={data.title}
          placeholder={t('测试用例标题')}
          onChange={(event) => onChange({ title: event.target.value })}
        />
        <label className={`testcase-status tone-${statusMeta.tone}`}>
          <StatusIcon size={14} />
          <select
            value={status}
            onChange={(event) =>
              onChange({ status: event.target.value as TestCaseStatus })
            }
          >
            {STATUS.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {t(entry.label)}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="ghost-button small"
          onClick={exportCsv}
          title={t('导出 CSV')}
        >
          <Download size={12} />
          CSV
        </button>
      </div>

      <div className="testcase-progress">
        <div className="testcase-progress-bar">
          <span style={{ width: `${progress}%` }} />
        </div>
        <span>
          {t('已通过 {passed}/{total}', {
            passed,
            total: steps.length,
          })}
          {failed > 0 ? ` · ${t('失败 {count}', { count: failed })}` : ''}
        </span>
      </div>

      <div className="testcase-templates">
        <span>{t('模板')}</span>
        {TEMPLATES.map((template) => (
          <button
            key={template.id}
            type="button"
            className="data-table-add"
            onClick={() =>
              patchSteps(
                template.steps.map((step) => ({
                  id: `step-${crypto.randomUUID()}`,
                  action: t(step.action),
                  expected: t(step.expected),
                  status: 'pending' as const,
                })),
              )
            }
          >
            {t(template.label)}
          </button>
        ))}
      </div>

      <div className="testcase-steps">
        <div className="testcase-step-row testcase-step-head">
          <span>#</span>
          <span>{t('操作步骤')}</span>
          <span>{t('预期结果')}</span>
          <span>{t('结果')}</span>
          <span />
        </div>
        {steps.map((step, index) => (
          <div className="testcase-step-row" key={step.id}>
            <span className="testcase-step-index">{index + 1}</span>
            <input
              value={step.action}
              placeholder={t('点击开始…')}
              onChange={(event) =>
                updateStep(step.id, { action: event.target.value })
              }
            />
            <input
              value={step.expected}
              placeholder={t('应该看到…')}
              onChange={(event) =>
                updateStep(step.id, { expected: event.target.value })
              }
            />
            <button
              type="button"
              className={`testcase-step-status status-${step.status ?? 'pending'}`}
              title={t('切换执行结果')}
              onClick={() => {
                const current = step.status ?? 'pending';
                const next =
                  STEP_STATUS[
                    (STEP_STATUS.indexOf(current) + 1) % STEP_STATUS.length
                  ];
                updateStep(step.id, { status: next });
              }}
            >
              {step.status === 'passed' ? (
                <CheckCircle2 size={13} />
              ) : step.status === 'failed' ? (
                <XCircle size={13} />
              ) : (
                <CircleDashed size={13} />
              )}
              {stepStatusLabel(step.status)}
            </button>
            <button
              type="button"
              className="testcase-remove"
              onClick={() =>
                patchSteps(steps.filter((entry) => entry.id !== step.id))
              }
              title={t('删除这一步')}
            >
              <Trash2 size={12} />
            </button>
          </div>
        ))}
        {steps.length === 0 && (
          <p className="structured-empty">
            {t('还没有步骤。点下面按钮或选一个模板。')}
          </p>
        )}
      </div>

      <button type="button" className="data-table-add" onClick={addStep}>
        <Plus size={12} /> {t('添加步骤')}
      </button>
    </div>
  );
}
