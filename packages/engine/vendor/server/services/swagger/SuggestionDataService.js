import { dataSuggestion, dataSuggestionTypes } from '../../utils/vlsresources';
import { ALL_FONTS_SUPPORTED, FONTSIZES_SUPPORTED } from '../../vlstpl_engine/constant';


export const getSuggestionData = (listDicts) => dataSuggestion(...listDicts);

export const getSuggestionType = dataSuggestionTypes;

export const getSupportedFontStyle = () => Object.keys(ALL_FONTS_SUPPORTED);

export const getSupportedFontSize = () => Object.keys(FONTSIZES_SUPPORTED);
