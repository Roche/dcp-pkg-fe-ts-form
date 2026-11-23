import { ValidationService } from '../ValidationService';
import type { TranslationFunction } from '../../types/FormOptions';

export const RequiredValidator = (value: any, translate: TranslationFunction = (key, params) => ValidationService.t(key, params)) => {
    if (value === null || value === undefined || value === '') {
        return { required: translate('form.required') };
    }

    if (typeof value === 'object') {
        if (Array.isArray(value) && value.length === 0) {
            return { required: translate('form.required') };
        } else if (Object.keys(value).length === 0) {
            return { required: translate('form.required') };
        }
    }

    return null;
};
