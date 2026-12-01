import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color, elevation, layout, space } from '../tokens';
import { webOnly } from './internal';

export type ScreenWidth = 'content' | 'form';

export interface ScreenProps {
  scroll?: boolean;
  width?: ScreenWidth;
  footer?: ReactNode;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  scrollProps?: Omit<ScrollViewProps, 'style' | 'contentContainerStyle' | 'children'>;
  testID?: string;
}

export function Screen({
  scroll = false,
  width = 'content',
  footer,
  children,
  style,
  contentContainerStyle,
  scrollProps,
  testID,
}: ScreenProps) {
  const insets = useSafeAreaInsets();
  const hasFooter = footer !== undefined && footer !== null;
  const maxWidth = width === 'form' ? layout.maxForm : layout.maxContent;

  const bodyPaddingBottom = hasFooter ? space[6] : Math.max(insets.bottom, space[6]);

  const innerWidthStyle: ViewStyle = {
    width: '100%',
    maxWidth,
    alignSelf: 'center',
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.root, style]}
      testID={testID}
    >
      {scroll ? (
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          {...webOnly({ tabIndex: 0 })}
          {...scrollProps}
          style={styles.fill}
          contentContainerStyle={[
            styles.scrollContent,
            innerWidthStyle,
            { paddingBottom: bodyPaddingBottom },
            contentContainerStyle,
          ]}
        >
          {children}
        </ScrollView>
      ) : (
        <View
          style={[
            styles.staticContent,
            innerWidthStyle,
            { paddingBottom: bodyPaddingBottom },
            contentContainerStyle,
          ]}
        >
          {children}
        </View>
      )}

      {hasFooter ? (
        <View
          style={[
            styles.dock,
            { paddingBottom: Math.max(insets.bottom, space[4]) },
          ]}
        >
          <View style={[styles.dockInner, innerWidthStyle]}>{footer}</View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: color.canvas,
  },
  fill: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: layout.gutter,
    paddingTop: space[4],
    gap: layout.section,
  },
  staticContent: {
    flex: 1,
    paddingHorizontal: layout.gutter,
    paddingTop: space[4],
    gap: layout.section,
  },
  dock: {
    flexShrink: 0,
    backgroundColor: color.raised,
    boxShadow: elevation.dock,
    paddingTop: space[3],
  },
  dockInner: {
    paddingHorizontal: layout.gutter,
    gap: space[2],
  },
});
