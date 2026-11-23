import { FormService } from '../FormService';
import { FormControl } from '../components/FormControl';
import { FormGroup } from '../components/FormGroup';
import { FormArray } from '../components/FormArray';
import { ControlService } from '../Services/ControlService';
import { ValidationService } from '../Validation/ValidationService';
import { Subscription } from 'rxjs';

describe('FormService', () => {
    let formService: FormService<any>;
    let subscriptions: Subscription[] = [];

    beforeEach(() => {
        formService = new FormService<any>();
        subscriptions = [];
    });

    afterEach(() => {
        // Unsubscribe all subscriptions
        subscriptions.forEach(sub => sub.unsubscribe());
        subscriptions = [];

        // Destroy all controls
        Object.values(formService.controlService.getControls()).forEach(control => {
            if ('destroy' in control && typeof control.destroy === 'function') {
                control.destroy();
            }
        });
    });

    it('should add and retrieve controls via controlService', () => {
        const nameControl = new FormControl('name', 'Alice');
        const ageControl = new FormControl('age', 30);

        formService.controlService.addControl(nameControl);
        formService.controlService.addControl(ageControl);

        expect(formService.getControl('name')).toBe(nameControl);
        expect(formService.getControl('age')).toBe(ageControl);
    });

    it('should get and update initial values', () => {
        formService = new FormService<Record<string, any>>({ name: 'Bob', age: 25, group: { city: 'Paris' }, items: [] });
        expect(formService.getInitialValues()).toEqual({ name: 'Bob', age: 25, group: { city: 'Paris' }, items: [] });

        formService.controlService.addControl(new FormControl('name', null));
        formService.controlService.addControl(new FormControl('age', null));
        const group = new FormGroup('group');
        group.addControl(new FormControl('city', 'Paris'));
        formService.controlService.addControl(group);
        const arr = new FormArray('items', formService, new ControlService());
        formService.controlService.addControl(arr);

        formService.updateInitialValues({ name: 'Charlie', age: 40 });
        expect(formService.getInitialValues()).toEqual({ name: 'Charlie', age: 40, group: { city: 'Paris' }, items: [] });
    });

    it('should get all controls recursively', () => {
        const nameControl = new FormControl('name', 'Alice');
        const group = new FormGroup('group');
        group.addControl(new FormControl('city', 'Berlin'));

        formService.controlService.addControl(nameControl);
        formService.controlService.addControl(group);

        const allControls = formService.getAllControlsRecursive();
        expect(allControls).toContain(nameControl);
        expect(allControls.some(ctrl => ctrl.name === 'city')).toBe(true);
    });

    it('should get form values', () => {
        const nameControl = new FormControl('name', 'Alice');
        const ageControl = new FormControl('age', 30);
        const group = new FormGroup('group');
        group.addControl(new FormControl('city', 'Berlin'));

        const arr = new FormArray('items', formService, new ControlService());
        arr.addControl(new FormControl('value', 42) as any);

        formService.controlService.addControl(nameControl);
        formService.controlService.addControl(ageControl);
        formService.controlService.addControl(group);
        formService.controlService.addControl(arr);

        expect(formService.getFormValues()).toEqual({
            name: 'Alice',
            age: 30,
            group: { city: 'Berlin' },
            items: [{ value: 42 }]
        });
    });

    it('should unregister a control', () => {
        const nameControl = new FormControl('name', 'Alice');
        formService.controlService.addControl(nameControl);
        expect(formService.getControl('name')).toBe(nameControl);

        formService.unregisterControl('name');
        expect(formService.getControl('name')).toBeNull();
    });

    it('should emit submit event with correct status', done => {
        const nameControl = new FormControl('name', 'Alice');
        formService.controlService.addControl(nameControl);

        const sub = formService.onSubmitListener().subscribe(event => {
            expect(event.status).toBe('submitted');
            expect(event.data.name).toBe('Alice');
            done();
        });
        subscriptions.push(sub);

        formService.onSubmitEvent('submitted');
    });

    it('should get and set values using itemGetter and FormControl API', () => {
        const nameControl = new FormControl('name', 'Alice');
        formService.controlService.addControl(nameControl);

        // Get value directly from FormService
        expect((formService.itemGetter('name') as FormControl<string | null>)?.getValue()).toBe('Alice');

        // Set value directly
        nameControl.setValue('Bob');
        expect((formService.itemGetter('name') as FormControl<string | null>)?.getValue()).toBe('Bob');
    });

    it('should get nested group and array values using itemGetter', () => {
        const group = new FormGroup('group');
        group.addControl(new FormControl('city', 'Berlin'));
        formService.controlService.addControl(group);

        const arr = new FormArray('items', formService, new ControlService());
        arr.addControl(new FormControl('value', 42));
        formService.controlService.addControl(arr);

        // Get nested values
        expect((formService.itemGetter('group.city') as FormControl<string | null>)?.getValue()).toBe('Berlin');
        expect((formService.itemGetter('items.0.value') as FormControl<number | null>)?.getValue()).toBe(42);
    });

    it('should track value changes via valueChangeSubject', done => {
        const control = new FormControl('name', 'Alice');
        formService.controlService.addControl(control);
        formService.registerSubscription(control);

        let callCount = 0;
        const sub = formService.valueChangeSubject.subscribe(() => {
            callCount++;
            if (callCount === 2) { // The first call is the initial emission
                sub.unsubscribe();
                done();
            }
        });
        subscriptions.push(sub);

        control.setValue('Charlie');
    });

    it('auto-submits only after a real debounced value change', () => {
        jest.useFakeTimers();
        const submitCallback = jest.fn().mockResolvedValue(undefined);
        const service = new FormService<any>({}, { autoSubmit: true, debounceTimeMs: 100, submitCallback });
        const control = new FormControl('name', 'Alice');
        service.controlService.addControl(control);
        service.registerSubscription(control);

        try {
            jest.advanceTimersByTime(200);
            control.setValue('Alice');
            jest.advanceTimersByTime(200);
            expect(submitCallback).not.toHaveBeenCalled();

            control.setValue('Bob');
            jest.advanceTimersByTime(99);
            expect(submitCallback).not.toHaveBeenCalled();
            jest.advanceTimersByTime(1);
            expect(submitCallback).toHaveBeenCalledTimes(1);
            expect(submitCallback).toHaveBeenCalledWith({ name: 'Bob' });
        } finally {
            service.destroy();
            jest.useRealTimers();
        }
    });

    it('does not flush a pending auto-submit on destroy', () => {
        jest.useFakeTimers();
        const submitCallback = jest.fn().mockResolvedValue(undefined);
        const service = new FormService({}, { autoSubmit: true, debounceTimeMs: 100, submitCallback });
        try {
            service.triggerUpdateEvent();
            service.destroy();
            jest.runAllTimers();
            expect(submitCallback).not.toHaveBeenCalled();
        } finally {
            jest.useRealTimers();
        }
    });

    it('coalesces overlapping manual and automatic submissions using the latest values', async () => {
        jest.useFakeTimers();
        let finishFirst!: () => void;
        const submitCallback = jest.fn()
            .mockImplementationOnce(() => new Promise<void>(resolve => { finishFirst = resolve; }))
            .mockResolvedValue(undefined);
        const service = new FormService<any>({}, { autoSubmit: true, debounceTimeMs: 100, submitCallback });
        const control = new FormControl('name', 'Alice');
        service.controlService.addControl(control);
        service.registerSubscription(control);

        try {
            const first = service.submit();
            control.setValue('Bob');
            jest.advanceTimersByTime(100);
            control.setValue('Charlie');
            const second = service.submit();
            jest.advanceTimersByTime(100);
            expect(submitCallback).toHaveBeenCalledTimes(1);
            let completed = false;
            void second.then(() => { completed = true; });
            await Promise.resolve();
            expect(completed).toBe(false);

            finishFirst();
            await Promise.all([first, second]);
            expect(submitCallback).toHaveBeenCalledTimes(2);
            expect(submitCallback).toHaveBeenNthCalledWith(1, { name: 'Alice' });
            expect(submitCallback).toHaveBeenNthCalledWith(2, { name: 'Charlie' });
        } finally {
            service.destroy();
            jest.useRealTimers();
        }
    });

    it('continues with a queued submission after the submit callback fails', async () => {
        let failFirst!: (error: Error) => void;
        const submitCallback = jest.fn()
            .mockImplementationOnce(() => new Promise<void>((_resolve, reject) => { failFirst = reject; }))
            .mockResolvedValue(undefined);
        const service = new FormService({}, { submitCallback });
        const statuses: string[] = [];
        service.onSubmitListener().subscribe(event => statuses.push(event.status));
        try {
            const first = service.submit();
            const second = service.submit();
            failFirst(new Error('failed'));
            await Promise.all([first, second]);
            expect(submitCallback).toHaveBeenCalledTimes(2);
            expect(statuses).toEqual(['failed', 'submitted']);
            await service.submit();
            expect(submitCallback).toHaveBeenCalledTimes(3);
        } finally {
            service.destroy();
        }
    });

    it('validates the latest values before a queued submission', async () => {
        let finishFirst!: () => void;
        const submitCallback = jest.fn(() => new Promise<void>(resolve => { finishFirst = resolve; }));
        const service = new FormService<any>({}, { submitCallback });
        const control = new FormControl('name', 'Alice');
        service.controlService.addControl(control, 'required');
        const statuses: string[] = [];
        service.onSubmitListener().subscribe(event => statuses.push(event.status));
        try {
            const first = service.submit();
            control.setValue('');
            const second = service.submit();
            finishFirst();
            await Promise.all([first, second]);
            expect(submitCallback).toHaveBeenCalledTimes(1);
            expect(statuses).toEqual(['submitted', 'failed']);
        } finally {
            service.destroy();
        }
    });

    it('releases the submission guard when transformation throws', async () => {
        const transformCallback = jest.fn()
            .mockImplementationOnce(() => { throw new Error('transform failed'); })
            .mockImplementation(values => values);
        const service = new FormService({}, { transformCallback });
        try {
            await expect(service.submit()).rejects.toThrow('transform failed');
            await expect(service.submit()).resolves.toBeUndefined();
        } finally {
            service.destroy();
        }
    });

    it('should report invalid state when a control is invalid', () => {
        const control = new FormControl('name', null);
        formService.controlService.addControl(control, 'required');

        const errors = formService.validate();
        expect(errors).toHaveProperty('name');
        expect(errors?.name).toHaveProperty('required');
        expect(formService.valid$.getValue()).toBe(false);
    });

    it('isolates form translations for direct and nested control validation', () => {
        const translate = (language: string) => (key: string, params?: Record<string, any>) =>
            `${language}:${key}${params ? `:${JSON.stringify(params)}` : ''}`;
        const first = new FormService<any>({}, { translationPrefix: 'first', translator: translate('A') });
        const second = new FormService<any>({}, { translationPrefix: 'second', translator: translate('B') });
        const plain = new FormService<any>();
        const firstControl = new FormControl('name', '', true);
        const secondControl = new FormControl('name', '');
        const plainControl = new FormControl('name', '');
        const group = new FormGroup<any>('group');
        const nested = new FormControl('short', 'x');
        const required = new FormControl('required', '', true);
        group.addControl(nested, 'minLength:3|maxLength:4');
        group.addControl(required);
        first.controlService.addControl(firstControl, 'required');
        first.controlService.addControl(group);
        second.controlService.addControl(secondControl, 'required');
        plain.controlService.addControl(plainControl, 'required');
        const array = new FormArray<any>('items', first, first.controlService);
        const email = new FormControl('email', 'invalid');
        array.addControl(email, 'email', 0);
        first.controlService.addControl(array);
        try {
            expect(ValidationService.t('form.required')).toBe('form.required');
            expect(first.validate()).toEqual({
                name: { required: 'A:first.form.required' },
                'group.short': { minLength: 'A:first.form.minLength:{"min":3}' },
                'items[0].email': { email: 'A:first.form.email' },
            });
            expect(second.validate()).toEqual({ name: { required: 'B:second.form.required' } });
            expect(plain.validate()).toEqual({ name: { required: 'form.required' } });
            expect(firstControl.validate()).toEqual({ required: 'A:first.form.required' });
            expect(required.validate()).toEqual({ required: 'A:first.form.required' });
            nested.setValue('y');
            expect(nested.errors$.getValue()).toEqual(['A:first.form.minLength:{"min":3}']);
            nested.setValue('longer');
            expect(nested.errors$.getValue()).toEqual(['A:first.form.maxLength:{"max":4}']);
            expect(email.validate()).toEqual({ email: 'A:first.form.email' });
            expect(secondControl.validate()).toEqual({ required: 'B:second.form.required' });
            expect(firstControl.getPath()).toBe('name');
            expect(first.controlService.getPath('name')).toBe('name');
        } finally {
            first.destroy();
            second.destroy();
            plain.destroy();
        }
    });

    it('uses explicit global defaults without changing them when forms specify options', () => {
        ValidationService.setTranslationPrefix('global');
        ValidationService.setTranslator(key => `default:${key}`);
        const configured = new FormService<any>({}, { translationPrefix: '', translator: key => `local:${key}` });
        const prefixOnly = new FormService<any>({}, { translationPrefix: 'local' });
        const translatorOnly = new FormService<any>({}, { translator: key => `local:${key}` });
        const fallback = new FormService<any>();
        const localControl = new FormControl('name', '');
        const prefixControl = new FormControl('name', '');
        const translatorControl = new FormControl('name', '');
        const fallbackControl = new FormControl('name', '');
        configured.controlService.addControl(localControl, 'required');
        prefixOnly.controlService.addControl(prefixControl, 'required');
        translatorOnly.controlService.addControl(translatorControl, 'required');
        fallback.controlService.addControl(fallbackControl, 'required');
        try {
            expect(localControl.validate()).toEqual({ required: 'local:form.required' });
            expect(prefixControl.validate()).toEqual({ required: 'default:local.form.required' });
            expect(translatorControl.validate()).toEqual({ required: 'local:global.form.required' });
            expect(fallbackControl.validate()).toEqual({ required: 'default:global.form.required' });
            expect(ValidationService.t('form.required')).toBe('default:global.form.required');
        } finally {
            configured.destroy();
            prefixOnly.destroy();
            translatorOnly.destroy();
            fallback.destroy();
            ValidationService.setTranslationPrefix(undefined);
            ValidationService.setTranslator(key => key);
        }
    });

    it('does not pass the translation context to custom validators', () => {
        const custom = jest.fn(() => null);
        const service = new FormService<any>({}, { translator: key => key });
        const control = new FormControl('name', 'Alice');
        service.controlService.addControl(control, custom);
        try {
            control.validate();
            service.validate();
            expect(custom.mock.calls).toEqual([['Alice'], ['Alice']]);
        } finally {
            service.destroy();
        }
    });

    it('should update dirty$ and pristine$ when a control value changes', () => {
        const control = new FormControl('name', 'Alice');
        formService.controlService.addControl(control);

        expect(formService.dirty).toBe(false);
        expect(formService.pristine).toBe(true);

        control.setValue('Bob');

        expect(formService.dirty).toBe(true);
        expect(formService.pristine).toBe(false);
    });

    it('should correctly aggregate dirty/pristine state for controls, groups, and arrays', () => {
        // Create a control
        const nameControl = new FormControl('name', 'Alice');
        formService.controlService.addControl(nameControl);

        // Create a group with a control
        const group = new FormGroup('group');
        const cityControl = new FormControl('city', 'Berlin');
        group.addControl(cityControl);
        formService.controlService.addControl(group);

        // Create an array with a group item
        const arr = new FormArray('items', formService, new ControlService());
        const itemGroup = new FormGroup('item');
        const valueControl = new FormControl('value', 42);
        itemGroup.addControl(valueControl);
        arr.addControl(itemGroup);
        formService.controlService.addControl(arr);

        // Initially, everything should be pristine
        expect(nameControl.dirty$.getValue()).toBe(false);
        expect(cityControl.dirty$.getValue()).toBe(false);
        expect(valueControl.dirty$.getValue()).toBe(false);
        expect(group.dirty).toBe(false);
        expect(arr.dirty).toBe(false);
        expect(formService.dirty).toBe(false);
        expect(formService.pristine).toBe(true);

        // Change the value of the control in the group
        cityControl.setValue('Hamburg');
        expect(cityControl.dirty$.getValue()).toBe(true);
        expect(group.dirty).toBe(true);
        expect(arr.dirty).toBe(false);
        expect(formService.dirty).toBe(true);
        expect(formService.pristine).toBe(false);

        // Reset cityControl to its initial value
        cityControl.setValue('Berlin');
        expect(cityControl.dirty$.getValue()).toBe(false);
        expect(group.dirty).toBe(false);
        expect(formService.dirty).toBe(false);
        expect(formService.pristine).toBe(true);

        // Change the value of the control in the array
        valueControl.setValue(99);
        expect(valueControl.dirty$.getValue()).toBe(true);
        expect(arr.dirty).toBe(true);
        expect(formService.dirty).toBe(true);

        // Change the value of the top-level control
        nameControl.setValue('Bob');
        expect(nameControl.dirty$.getValue()).toBe(true);
        expect(formService.dirty).toBe(true);

        // Reset all controls to their initial values
        valueControl.setValue(42);
        nameControl.setValue('Alice');
        expect(valueControl.dirty$.getValue()).toBe(false);
        expect(nameControl.dirty$.getValue()).toBe(false);
        expect(arr.dirty).toBe(false);
        expect(formService.dirty).toBe(false);
        expect(formService.pristine).toBe(true);
    });
});