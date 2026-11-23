import { ValidationService } from '../ValidationService';
import type { TranslationFunction } from '../../types/FormOptions';

export const MinLengthValidator = (value: string, minLength: number, translate: TranslationFunction = (key, params) => ValidationService.t(key, params)) => {
    if (!value) {
        return null;
    }
    
    if (value.length && value.length < minLength) {
        return { minLength: translate('form.minLength', { min: minLength }) };
    }
    
    return null;
};
