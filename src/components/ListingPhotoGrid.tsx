import React, { useMemo, useRef, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { Ionicons } from '@expo/vector-icons';
import { photoDropIndex, type CollectionImage } from '../lib/photoCollection';
import { theme } from '../lib/theme';

type Props = {
  images: CollectionImage[];
  cellSize: number;
  gap: number;
  columns: number;
  canManage: boolean;
  busy?: boolean;
  onOpen: (index: number) => void;
  onDelete: (image: CollectionImage) => void;
  onReorder: (from: number, to: number) => void;
  onDraggingChange?: (dragging: boolean) => void;
};

/**
 * The Photos tab grid. Owners and managers drag listing photos into a new order
 * and delete one from the overlay button. Review photos stay fixed.
 */
export function ListingPhotoGrid({
  images,
  cellSize,
  gap,
  columns,
  canManage,
  busy,
  onOpen,
  onDelete,
  onReorder,
  onDraggingChange,
}: Props) {
  const listingCount = images.filter((img) => !img.fromReview).length;
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const overRef = useRef<number | null>(null);

  const begin = (index: number) => {
    setDragFrom(index);
    setDragOver(index);
    overRef.current = index;
    onDraggingChange?.(true);
  };
  const hover = (index: number) => {
    if (images[index]?.fromReview) return;
    setDragOver(index);
    overRef.current = index;
  };
  const end = (from: number, to: number) => {
    setDragFrom(null);
    setDragOver(null);
    overRef.current = null;
    onDraggingChange?.(false);
    if (from >= 0 && to >= 0 && from !== to) onReorder(from, to);
  };

  return (
    <View style={[styles.grid, { gap }]}>
      {images.map((img, index) => (
        <PhotoCell
          key={img.key}
          image={img}
          index={index}
          cellSize={cellSize}
          gap={gap}
          columns={columns}
          listingCount={listingCount}
          canManage={canManage}
          busy={!!busy}
          lifted={dragFrom === index}
          targeted={dragOver === index && dragFrom !== index && !img.fromReview}
          onOpen={onOpen}
          onDelete={onDelete}
          onBegin={begin}
          onHover={hover}
          onEnd={end}
          overRef={overRef}
        />
      ))}
    </View>
  );
}

function PhotoCell({
  image,
  index,
  cellSize,
  gap,
  columns,
  listingCount,
  canManage,
  busy,
  lifted,
  targeted,
  onOpen,
  onDelete,
  onBegin,
  onHover,
  onEnd,
  overRef,
}: {
  image: CollectionImage;
  index: number;
  cellSize: number;
  gap: number;
  columns: number;
  listingCount: number;
  canManage: boolean;
  busy: boolean;
  lifted: boolean;
  targeted: boolean;
  onOpen: (index: number) => void;
  onDelete: (image: CollectionImage) => void;
  onBegin: (index: number) => void;
  onHover: (index: number) => void;
  onEnd: (from: number, to: number) => void;
  overRef: React.MutableRefObject<number | null>;
}) {
  const dragged = useRef(false);
  const dropped = useRef(false);
  const canDrag = canManage && !image.fromReview && !busy && listingCount > 1;
  const beginRef = useRef(onBegin);
  const hoverRef = useRef(onHover);
  const endRef = useRef(onEnd);
  const openRef = useRef(onOpen);
  beginRef.current = onBegin;
  hoverRef.current = onHover;
  endRef.current = onEnd;
  openRef.current = onOpen;

  const bindWebDrag = (node: any) => {
    if (Platform.OS !== 'web' || !node) return;
    node.draggable = canDrag;
    node.style.cursor = canDrag ? 'grab' : 'pointer';
    node.setAttribute(
      'aria-label',
      `Photo ${index + 1}${image.fromReview ? ', from a review' : ''}${canDrag ? '. Drag to reorder' : ''}`
    );
    node.ondragstart = (event: DragEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest?.('[data-testid^="photo-delete"]')) {
        event.preventDefault();
        return;
      }
      dragged.current = true;
      dropped.current = false;
      event.dataTransfer?.setData('text/plain', String(index));
      if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
      beginRef.current(index);
    };
    node.ondragover = (event: DragEvent) => {
      if (image.fromReview) return;
      event.preventDefault();
      hoverRef.current(index);
    };
    node.ondrop = (event: DragEvent) => {
      if (image.fromReview) return;
      event.preventDefault();
      dropped.current = true;
      const from = Number(event.dataTransfer?.getData('text/plain'));
      endRef.current(Number.isFinite(from) ? from : -1, index);
    };
    node.ondragend = () => {
      if (!dropped.current) endRef.current(-1, -1);
      dropped.current = false;
    };
    node.onclick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest?.('[data-testid^="photo-delete"]')) return;
      if (dragged.current) {
        dragged.current = false;
        return;
      }
      openRef.current(index);
    };
  };

  const gesture = useMemo(() => {
    const pan = Gesture.Pan()
      .runOnJS(true)
      .enabled(canDrag && Platform.OS !== 'web')
      .activateAfterLongPress(220)
      .onStart(() => beginRef.current(index))
      .onUpdate((event) => {
        const originX = (index % columns) * (cellSize + gap);
        const originY = Math.floor(index / columns) * (cellSize + gap);
        const next = photoDropIndex(
          originX + event.x,
          originY + event.y,
          cellSize,
          gap,
          columns,
          listingCount
        );
        if (next >= 0) hoverRef.current(next);
      })
      .onEnd(() => endRef.current(index, overRef.current ?? index))
      .onFinalize((_event, success) => {
        if (!success) endRef.current(-1, -1);
      });
    const tap = Gesture.Tap()
      .runOnJS(true)
      .onEnd(() => openRef.current(index));
    return Gesture.Exclusive(pan, tap);
  }, [canDrag, index, columns, cellSize, gap, listingCount, overRef]);

  const frame = (
    <View style={[styles.cell, { width: cellSize, height: cellSize }]}>
      <Image source={{ uri: image.uri }} style={styles.image} resizeMode="cover" />
      {image.fromReview ? <Text style={styles.badge}>Review</Text> : null}
      {canManage && !image.fromReview && index === 0 ? (
        <Text style={styles.badge} testID="listing-photo-cover">
          Cover
        </Text>
      ) : null}
    </View>
  );

  const body =
    Platform.OS !== 'web' && canDrag ? (
      <GestureDetector gesture={gesture}>{frame}</GestureDetector>
    ) : Platform.OS === 'web' ? (
      frame
    ) : (
      <Pressable
        onPress={() => onOpen(index)}
        accessibilityRole="imagebutton"
        accessibilityLabel={`Photo ${index + 1}${image.fromReview ? ', from a review' : ''}`}
        style={styles.fill}
      >
        {frame}
      </Pressable>
    );

  return (
    <View
      ref={bindWebDrag}
      style={[styles.slot, targeted && styles.targeted, lifted && styles.lifted]}
      testID={`grid-photo-${index}`}
    >
      {body}
      {canManage && !image.fromReview ? (
        <Pressable
          onPress={() => onDelete(image)}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Delete photo"
          style={styles.delete}
          testID={`photo-delete-${index}`}
        >
          <Ionicons name="trash" size={14} color="#fff" />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  slot: { position: 'relative' },
  fill: { flex: 1 },
  cell: { backgroundColor: theme.colors.surfaceDark, overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  targeted: { opacity: 0.55 },
  lifted: { opacity: 0.4 },
  badge: {
    position: 'absolute',
    left: 4,
    bottom: 4,
    color: '#fff',
    fontSize: 10,
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: 4,
    borderRadius: 6,
    overflow: 'hidden',
  },
  delete: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
