import { ForestMap } from '../features/map/ForestMap';
import './app.css';

type Screen = 'map';

export function App() {
  const screen: Screen = 'map';

  if (screen === 'map') {
    return <ForestMap onSelect={() => undefined} />;
  }

  return null;
}
