import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { requestWidgetUpdate } from 'react-native-android-widget';
import { VakitWidget } from './vakit';

export async function loadData() {
  try { return JSON.parse((await AsyncStorage.getItem('wd')) || 'null'); } catch (e) { return null; }
}

export async function widgetTaskHandler(props) {
  const a = props.widgetAction;
  if (a === 'WIDGET_DELETED') return;
  const data = await loadData();
  props.renderWidget(<VakitWidget data={data} />);
}

export async function saveAndRefresh(data) {
  try { await AsyncStorage.setItem('wd', JSON.stringify(data)); } catch (e) {}
  try {
    await requestWidgetUpdate({ widgetName: 'Vakit', renderWidget: () => <VakitWidget data={data} /> });
  } catch (e) {}
}
