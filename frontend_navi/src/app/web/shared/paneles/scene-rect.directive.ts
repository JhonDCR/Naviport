import { computed, Directive, input } from '@angular/core';
import type { CanvasRect } from './browser-scene';

@Directive({
  selector: '[appSceneRect]',
  host: {
    '[style.position]': 'rect() ? "absolute" : null',
    '[style.inset-inline-start.px]': 'rect()?.x',
    '[style.inset-block-start.px]': 'rect()?.y',
    '[style.inline-size.px]': 'rect()?.width',
    '[style.block-size.px]': 'rect()?.height',
    '[style.box-sizing]': 'rect() ? "border-box" : null',
  },
})
export class SceneRectDirective {
  readonly appSceneRect = input<CanvasRect | null | undefined>();
  readonly rect = computed(() => this.appSceneRect());
}
