import { ReactFlowProvider } from '@xyflow/react';
import Workspace from './Workspace';

export default function App() {
  return (
    <ReactFlowProvider>
      <Workspace />
    </ReactFlowProvider>
  );
}
