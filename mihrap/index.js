import { registerRootComponent } from 'expo';
import { registerWidgetTaskHandler } from 'react-native-android-widget';
import App from './App';
import { widgetTaskHandler } from './widgets/handler';

registerRootComponent(App);
registerWidgetTaskHandler(widgetTaskHandler);
