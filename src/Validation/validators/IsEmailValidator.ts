import { ValidationService } from '../ValidationService';
import type { TranslationFunction } from '../../types/FormOptions';

export const IsEmailValidator = (value: string, translate: TranslationFunction = (key, params) => ValidationService.t(key, params)) => {
    if (!value) {
        return null;
    }

    // Simple email regex pattern
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailPattern.test(value)) {
        return { email: translate('form.email') };
    }

    return null;
};