import React from 'react';
import { Composition } from 'remotion';
import { CodeLyricComposition } from './CodeLyricComposition';
import {
  CONFIDENT_PRESET,
  DECEMBER_PRESET,
  FLOWER_IN_A_HURRICANE_PRESET,
  ILL_LIKE_YOU_PRESET,
  KISS_AND_TELL_PRESET,
  MERRY_CHRISTMAS_PRESET,
  UNDER_ARREST_PRESET,
  YOU_LANY_PRESET,
} from './presets';
import { CodeLyricProject, getDimensionsForAspect } from './types';

export const RemotionRoot: React.FC = () => {
  const uaDims = getDimensionsForAspect(UNDER_ARREST_PRESET.visual.aspectRatio);
  const ylDims = getDimensionsForAspect(YOU_LANY_PRESET.visual.aspectRatio);
  const fhDims = getDimensionsForAspect(FLOWER_IN_A_HURRICANE_PRESET.visual.aspectRatio);
  const ilDims = getDimensionsForAspect(ILL_LIKE_YOU_PRESET.visual.aspectRatio);
  const cfDims = getDimensionsForAspect(CONFIDENT_PRESET.visual.aspectRatio);
  const ktDims = getDimensionsForAspect(KISS_AND_TELL_PRESET.visual.aspectRatio);
  const mcDims = getDimensionsForAspect(MERRY_CHRISTMAS_PRESET.visual.aspectRatio);
  const decDims = getDimensionsForAspect(DECEMBER_PRESET.visual.aspectRatio);

  const calcMeta = ({ props }: { props: { project: CodeLyricProject } }) => {
    const dims = getDimensionsForAspect(props.project.visual.aspectRatio);
    return {
      durationInFrames: Math.max(
        60,
        Math.round(props.project.durationSec * (props.project.fps || 60))
      ),
      fps: props.project.fps || 60,
      width: dims.width,
      height: dims.height,
    };
  };

  return (
    <>
      <Composition
        id="UnderArrest"
        component={CodeLyricComposition}
        durationInFrames={Math.round(UNDER_ARREST_PRESET.durationSec * UNDER_ARREST_PRESET.fps)}
        fps={UNDER_ARREST_PRESET.fps}
        width={uaDims.width}
        height={uaDims.height}
        defaultProps={{ project: UNDER_ARREST_PRESET }}
        calculateMetadata={calcMeta}
      />
      <Composition
        id="YouLany"
        component={CodeLyricComposition}
        durationInFrames={Math.round(YOU_LANY_PRESET.durationSec * YOU_LANY_PRESET.fps)}
        fps={YOU_LANY_PRESET.fps}
        width={ylDims.width}
        height={ylDims.height}
        defaultProps={{ project: YOU_LANY_PRESET }}
        calculateMetadata={calcMeta}
      />
      <Composition
        id="FlowerInAHurricane"
        component={CodeLyricComposition}
        durationInFrames={Math.round(FLOWER_IN_A_HURRICANE_PRESET.durationSec * FLOWER_IN_A_HURRICANE_PRESET.fps)}
        fps={FLOWER_IN_A_HURRICANE_PRESET.fps}
        width={fhDims.width}
        height={fhDims.height}
        defaultProps={{ project: FLOWER_IN_A_HURRICANE_PRESET }}
        calculateMetadata={calcMeta}
      />
      <Composition
        id="IllLikeYou"
        component={CodeLyricComposition}
        durationInFrames={Math.round(ILL_LIKE_YOU_PRESET.durationSec * ILL_LIKE_YOU_PRESET.fps)}
        fps={ILL_LIKE_YOU_PRESET.fps}
        width={ilDims.width}
        height={ilDims.height}
        defaultProps={{ project: ILL_LIKE_YOU_PRESET }}
        calculateMetadata={calcMeta}
      />
      <Composition
        id="Confident"
        component={CodeLyricComposition}
        durationInFrames={Math.round(CONFIDENT_PRESET.durationSec * CONFIDENT_PRESET.fps)}
        fps={CONFIDENT_PRESET.fps}
        width={cfDims.width}
        height={cfDims.height}
        defaultProps={{ project: CONFIDENT_PRESET }}
        calculateMetadata={calcMeta}
      />
      <Composition
        id="KissAndTell"
        component={CodeLyricComposition}
        durationInFrames={Math.round(KISS_AND_TELL_PRESET.durationSec * KISS_AND_TELL_PRESET.fps)}
        fps={KISS_AND_TELL_PRESET.fps}
        width={ktDims.width}
        height={ktDims.height}
        defaultProps={{ project: KISS_AND_TELL_PRESET }}
        calculateMetadata={calcMeta}
      />
      <Composition
        id="MerryChristmas"
        component={CodeLyricComposition}
        durationInFrames={Math.round(MERRY_CHRISTMAS_PRESET.durationSec * MERRY_CHRISTMAS_PRESET.fps)}
        fps={MERRY_CHRISTMAS_PRESET.fps}
        width={mcDims.width}
        height={mcDims.height}
        defaultProps={{ project: MERRY_CHRISTMAS_PRESET }}
        calculateMetadata={calcMeta}
      />
      <Composition
        id="December"
        component={CodeLyricComposition}
        durationInFrames={Math.round(DECEMBER_PRESET.durationSec * DECEMBER_PRESET.fps)}
        fps={DECEMBER_PRESET.fps}
        width={decDims.width}
        height={decDims.height}
        defaultProps={{ project: DECEMBER_PRESET }}
        calculateMetadata={calcMeta}
      />
    </>
  );
};
