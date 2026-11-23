import { Validators } from './validators';
import type { ValidationRule } from "../types/ValidationRule";
import type { TranslationFunction } from '../types/FormOptions';
import type { IValidatable, ValidationErrors } from '../interfaces/IValidatable';

export class ValidationService {
    private static translator: TranslationFunction = (key, params) => key; // fallback
    private static translationPrefix: string | undefined;
    private static contextualValidators = new WeakMap<Function, (value: any, translate?: TranslationFunction) => any>();

    static setTranslator(translator: TranslationFunction) {
        this.translator = translator;
    }

    static setTranslationPrefix(prefix?: string) {
        this.translationPrefix = prefix;
    }

    static t(key: string, params?: Record<string, any>, options?: { translationPrefix?: string; translator?: TranslationFunction }): string {
        const prefix = options?.translationPrefix ?? this.translationPrefix;
        const fullKey = prefix ? `${prefix}.${key}` : key;
        return (options?.translator ?? this.translator)(fullKey, params);
    }

    // Parse the validation string and return the corresponding validation functions
    static parseValidation(validation: ValidationRule): Function[] {

        if (!validation) {
            return [];
        }

        if (!(typeof validation === "string")) {
            return (Array.isArray(validation) ? validation : [validation])
        }

        const validationFunctions: Function[] = [];
        const validators = {
            required: (value: any, _params: any[], translate?: TranslationFunction) => Validators.required(value, translate),
            email: (value: any, _params: any[], translate?: TranslationFunction) => Validators.email(value, translate),
            minLength: (value: any, params: any[], translate?: TranslationFunction) => Validators.minLength(value, params[0], translate),
            maxLength: (value: any, params: any[], translate?: TranslationFunction) => Validators.maxLength(value, params[0], translate),
        };

        // Split validation rules by `|` and map to validator functions
        const rules = validation.split("|");
        rules.forEach((rule) => {
            const [validatorName, paramString] = rule.split(":");
            const validator = validators[validatorName as keyof typeof validators];

            // Ensure the validator is a function before adding it
            if (Object.prototype.hasOwnProperty.call(validators, validatorName) && typeof validator === "function") {
                const params = paramString ? this.parseParams(paramString) : [];
                const contextualValidator = (value: any, translate?: TranslationFunction) => validator(value, params, translate);
                const validate = (value: any) => contextualValidator(value);
                this.contextualValidators.set(validate, contextualValidator);
                validationFunctions.push(validate);
            } else {
                console.warn(`Validator "${validatorName}" is not a valid function.`);
            }
        });

        return validationFunctions;
    }

    // Helper method to parse parameters from a string
    private static parseParams(paramString: string): any[] {
        const params = paramString.split(",").map((param) => {
            const numParam = Number(param);
            return isNaN(numParam) ? param : numParam;
        });

        return params;
    }

    // Validate a single control value against its validators
    static runValidator(value: any, validator: Function, translate?: TranslationFunction): any {
        const contextualValidator = this.contextualValidators.get(validator);
        if (contextualValidator) {
            return contextualValidator(value, translate);
        }
        if (validator === Validators.required || validator === Validators.email) {
            return validator(value, translate);
        }
        return validator(value);
    }

    static validateControl(value: any, validators: Function[], translate?: TranslationFunction): any {
        for (const validator of validators) {
            const error = this.runValidator(value, validator, translate);
            if (error) {
                return error;  // Return the first validation error
            }
        }
        return null;  // No errors
    }

    // Validate the entire form and return errors as a map of control names/paths to error messages
    static validateForm<T>(controls: { [K in keyof T]: IValidatable }, translate?: TranslationFunction): ValidationErrors | null {
        const errors: ValidationErrors = {};
        Object.keys(controls).forEach((key) => {
            const control = controls[key as keyof T];
            const error = this.validateControl(control.getValue(), control.getValidators(), translate);
            if (error) {
                errors[control.getPath()] = error;  // Store error for this control
            }
        });

        // If no errors are found, return null
        return Object.keys(errors).length > 0 ? errors : null;
    }
}
