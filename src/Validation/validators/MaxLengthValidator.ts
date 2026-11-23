import { ValidationService } from '../ValidationService';
import type { TranslationFunction } from '../../types/FormOptions';

export const MaxLengthValidator = (value: string, maxLength: number, translate: TranslationFunction = (key, params) => ValidationService.t(key, params)) => {
    if (!value) {
        return null;
    }

    if (value.length > maxLength) {
        return { maxLength: translate('form.maxLength', { max: maxLength }) };
    }
    
    return null;
};
