"use client";

import OptionCombobox from "@/components/ui/OptionCombobox";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";

import HelpHint from "@/components/shared/HelpHint";
import { Alert, Field, inputClass, primaryButtonClass } from "@/components/ui/form";
import { registerFromQr } from "@/lib/actions/patients";
import { uploadPatientPhoto } from "@/lib/storage";
import {
  qrRegistrationSchema,
  SPECIES,
  SEXES,
  validatePhoto,
  type QrRegistrationValues,
} from "@/lib/validations";

export function RegisterForm({
  initialCode = "",
  lockedCode = false,
}: {
  initialCode?: string;
  lockedCode?: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const previewRef = useRef<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<QrRegistrationValues>({
    resolver: zodResolver(qrRegistrationSchema),
    defaultValues: {
      qrCode: initialCode,
      fullName: "",
      dni: "",
      phone: "",
      email: "",
      name: "",
      species: "Perro",
      breed: "",
      sex: "Desconocido",
      birthDate: "",
      weightKg: "",
    },
  });

  useEffect(() => {
    return () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    };
  }, []);

  function replacePreview(next: string | null) {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = next;
    setPreview(next);
  }

  function rememberFile(next: File | null) {
    setFile(next);
    replacePreview(next ? URL.createObjectURL(next) : null);
  }

  async function onSubmit(values: QrRegistrationValues) {
    setServerError(null);
    if (file) {
      const invalid = validatePhoto(file);
      if (invalid) {
        setPhotoError(invalid);
        return;
      }
    }

    setPending(true);
    try {
      const photoUrl = file ? await uploadPatientPhoto(file) : "";
      const result = await registerFromQr({ ...values, photoUrl });
      if (!result.ok) {
        setServerError(result.error);
        return;
      }
      if (result.qrCode) {
        router.push(`/p/${result.qrCode}`);
        return;
      }
      if (result.id) router.push(`/pacientes/${result.id}`);
    } catch (error) {
      setServerError(error instanceof Error ? error.message : "No se pudo completar el registro.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-8" noValidate>
      <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
        <div className="flex items-center gap-1.5">
          <h2 className="text-base font-semibold text-aguara-ink">Código del QR</h2>
          <HelpHint
            text={`Si escaneaste un tag, el código ya viene cargado. Si no, lo generamos al guardar. ${
              lockedCode ? "Vinculado a este tag." : "Opcional. Ej: AG-8K2M9PQR"
            }`}
          />
        </div>
        <div className="mt-5">
          <Field
            label="Código"
            error={errors.qrCode?.message}
          >
            <input
              {...register("qrCode")}
              readOnly={lockedCode}
              className={`${inputClass} ${lockedCode ? "bg-aguara-mist" : ""}`}
              placeholder="Se genera solo si lo dejás vacío"
            />
          </Field>
        </div>
      </section>

      <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
        <h2 className="text-base font-semibold text-aguara-ink">Tutor</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Field label="Nombre y apellido" error={errors.fullName?.message}>
            <input {...register("fullName")} autoComplete="name" className={inputClass} />
          </Field>
          <Field label="DNI" error={errors.dni?.message}>
            <input {...register("dni")} className={inputClass} />
          </Field>
          <Field label="Teléfono" error={errors.phone?.message}>
            <input {...register("phone")} type="tel" autoComplete="tel" className={inputClass} />
          </Field>
          <Field label="Email" error={errors.email?.message}>
            <input {...register("email")} type="email" autoComplete="email" className={inputClass} />
          </Field>
        </div>
      </section>

      <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
        <h2 className="text-base font-semibold text-aguara-ink">Mascota</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Field label="Nombre" error={errors.name?.message}>
            <input {...register("name")} className={inputClass} />
          </Field>
          <Field label="Especie" error={errors.species?.message}>
            <OptionCombobox
              {...register("species")}
              value={watch("species")}
              placeholder="Buscar especie…"
              className={inputClass}
            >
              {SPECIES.map((species) => (
                <option key={species} value={species}>
                  {species}
                </option>
              ))}
            </OptionCombobox>
          </Field>
          <Field label="Raza" error={errors.breed?.message}>
            <input {...register("breed")} className={inputClass} />
          </Field>
          <Field label="Sexo" error={errors.sex?.message}>
            <OptionCombobox {...register("sex")} value={watch("sex")} className={inputClass}>
              {SEXES.map((sex) => (
                <option key={sex} value={sex}>
                  {sex}
                </option>
              ))}
            </OptionCombobox>
          </Field>
          <Field label="Fecha de nacimiento" error={errors.birthDate?.message}>
            <input {...register("birthDate")} type="date" className={inputClass} />
          </Field>
          <Field label="Peso (kg)" error={errors.weightKg?.message}>
            <input
              {...register("weightKg")}
              inputMode="decimal"
              placeholder="ej. 12,4"
              className={inputClass}
            />
          </Field>
          <div className="sm:col-span-2">
            <label className="block">
              <span className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-aguara-ink">
                Foto
                <HelpHint text="JPG, PNG o WebP. Hasta 4 MB." label="Ayuda: Foto" />
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className={`${inputClass} py-2 file:mr-3 file:rounded-full file:border-0 file:bg-aguara-cream file:px-3 file:py-1 file:text-sm file:font-medium file:text-aguara-ink`}
                onChange={(event) => {
                  const next = event.target.files?.[0] ?? null;
                  if (!next) {
                    rememberFile(null);
                    setPhotoError(null);
                    return;
                  }
                  const invalid = validatePhoto(next);
                  if (invalid) {
                    rememberFile(null);
                    setPhotoError(invalid);
                    event.target.value = "";
                    return;
                  }
                  setPhotoError(null);
                  rememberFile(next);
                }}
              />
              {photoError ? (
                <span className="mt-1.5 block text-sm text-red-700">{photoError}</span>
              ) : null}
            </label>
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={preview}
                alt="Vista previa de la foto"
                className="mt-4 size-20 rounded-full object-cover"
              />
            ) : null}
          </div>
        </div>
      </section>

      {serverError ? <Alert>{serverError}</Alert> : null}

      <button type="submit" className={primaryButtonClass} disabled={pending}>
        {pending ? "Registrando…" : "Registrar mascota y tutor"}
      </button>
    </form>
  );
}
