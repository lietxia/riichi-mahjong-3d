import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { startNewGame } from './game/controller';
import './styles.css';

startNewGame({ length: 'east', dwellMs: 300 });

createRoot(document.getElementById('root')!).render(<App />);
