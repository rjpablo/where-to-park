// Only here because a server export needs at least one screen route. Every other path,
// including "/", is a 301 from the API routes next to it.
import { Text } from 'react-native';

export default function Moved() {
  return <Text>Where To Park is now Parkaboo: https://parkaboo.expo.app</Text>;
}
