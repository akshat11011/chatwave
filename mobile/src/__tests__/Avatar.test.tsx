import { render, screen } from '@testing-library/react-native';
import { Provider } from 'react-redux';
import { store } from '../store';
import { Avatar } from '../components/Avatar';

const renderWithStore = (ui: React.ReactElement) => render(<Provider store={store}>{ui}</Provider>);

it('shows initials', async () => {
  await renderWithStore(<Avatar name="Riya Sen" color="#f00" />);
  expect(screen.getByText('RS')).toBeOnTheScreen();
  expect(screen.queryByTestId('online-dot')).toBeNull();
});

it('shows a green dot when online', async () => {
  await renderWithStore(<Avatar name="Riya Sen" color="#f00" online />);
  expect(screen.getByTestId('online-dot')).toBeOnTheScreen();
  expect(screen.getByLabelText('Riya Sen, online')).toBeOnTheScreen();
});
