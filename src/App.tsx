import { ReactFlowProvider } from '@xyflow/react';
import { GlobalTooltip } from './GlobalTooltip';
import Workspace from './Workspace';

export default function App() {
  return (
    <ReactFlowProvider>
      <Workspace />
      <GlobalTooltip />
    </ReactFlowProvider>
  );
}
