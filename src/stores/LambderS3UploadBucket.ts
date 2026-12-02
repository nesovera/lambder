import type { S3Client, S3ClientConfig } from "@aws-sdk/client-s3";
import {
    assertObjectOptions,
    assertPinnedObjectKey,
    assertSignatureLifetime,
    type LambderUploadBucket,
    type LambderUploadContentDisposition,
    type LambderUploadFileFacts,
    type LambderUploadMethod,
    type LambderUploadObjectOptions,
    type LambderUploadRule,
    type LambderUploadTicket,
    type LambderUploadVerdict,
} from "../shared/contracts/LambderUploadBucket.js";
import { contentDispositionHeader } from "../shared/util/LambderContentDisposition.js";
import { uploadObjectFormFields, uploadObjectHeaders } from "../shared/wire/LambderUploadObjectFields.js";
import { refuseUnacceptedUpload } from "../shared/wire/LambderUploadRefusal.js";
import { installHint } from "./LambderSdkInstallHint.js";
import type { LambderMemoryUploadBucketOptions } from "./LambderMemoryUploadBucket.js";
import { LAMBDER_BACKEND_SWAP } from "../shared/util/LambderTestingDoors.js";
import { delegateToTwin, registerSwappableInstance } from "../shared/util/LambderSwappableInstances.js";

export type LambderS3UploadBucketOptions = {
    bucket: string;
    /** A ready client, e.g. one shared with the rest of the app. */
    client?: S3Client;
    /** Otherwise the client is created from this on first use: `{ region }`. */
    clientConfig?: S3ClientConfig;
    /** How long a ticket stays usable, unless a ticket says otherwise. Default: 600 seconds, enough for a large file on a slow phone. */
    ticketLifetimeSeconds?: number;
    /** How long a download link reads the object, unless a link says otherwise. Default: 300 seconds. */
    downloadLifetimeSeconds?: number;
    /**
     * How the browser sends a file: `POST`, a presigned POST, which S3 takes;
     * or `PUT`, a presigned PUT, for a store that has no POST policies
     * (Cloudflare R2). Both pin the same facts. Default: `POST`. The bucket
     * cannot tell S3 from another store behind an endpoint, so a store that
     * refuses POST is named here.
     */
    uploadMethod?: LambderUploadMethod;
};

/** The S3 error names that mean nothing is stored under the key: HeadObject answers NotFound, the other calls NoSuchKey. */
const MISSING_OBJECT_ERROR_NAMES: readonly string[] = ["NotFound", "NoSuchKey"];

/** Every LambderUploadBucket member, which the swap door hands to a memory twin. */
const UPLOAD_BUCKET_MEMBERS: Record<keyof LambderUploadBucket, true> = {
    issueUploadTicket: true, verifyUploadedObject: true, issueDownloadUrl: true,
    readObject: true, writeObject: true, copyObject: true, deleteObject: true,
};

type ClientSdk = typeof import("@aws-sdk/client-s3");
type PresignedPostSdk = typeof import("@aws-sdk/s3-presigned-post");
type RequestPresignerSdk = typeof import("@aws-sdk/s3-request-presigner");

/**
 * An S3 bucket browsers upload to directly (see LambderUploadBucket).
 *
 * A ticket is an S3 presigned POST whose policy pins the key, the content
 * type, the exact byte size and the SHA-256 checksum, so S3 itself refuses
 * any other file. That needs S3's POST policies with checksum fields: S3, or
 * a store that implements them. A store without them (Cloudflare R2) takes
 * `uploadMethod: "PUT"`: a presigned PUT whose signature covers the same
 * facts as headers (the length, the type and the checksum), so the store
 * refuses any other file just the same.
 *
 * Signing a ticket or a download link is arithmetic over the function's
 * credentials and reaches nothing; verifying, reading, writing, copying and
 * deleting are calls to the bucket. A signature lives at most seven days,
 * and never past the credentials that made it: a Lambda's role credentials
 * last hours, so a link meant to outlive them needs long-lived keys. Needs @aws-sdk/client-s3,
 * @aws-sdk/s3-presigned-post and @aws-sdk/s3-request-presigner, optional peer
 * dependencies each loaded the first time a call needs it, so an app that
 * never uploads never loads them.
 */
export class LambderS3UploadBucket implements LambderUploadBucket {
    private readonly bucket: string;
    private readonly ticketLifetimeSeconds: number;
    private readonly downloadLifetimeSeconds: number;
    private readonly uploadMethod: LambderUploadMethod;
    private readonly clientConfig: S3ClientConfig | undefined;
    private client: S3Client | undefined;
    private clientSdk: Promise<ClientSdk> | undefined;
    private presignedPostSdk: Promise<PresignedPostSdk> | undefined;
    private requestPresignerSdk: Promise<RequestPresignerSdk> | undefined;

    constructor({ bucket, client, clientConfig, ticketLifetimeSeconds = 600, downloadLifetimeSeconds = 300, uploadMethod = "POST" }: LambderS3UploadBucketOptions){
        if(!bucket.trim()) throw new Error("bucket is required");
        assertSignatureLifetime(ticketLifetimeSeconds, "ticketLifetimeSeconds");
        assertSignatureLifetime(downloadLifetimeSeconds, "downloadLifetimeSeconds");
        this.bucket = bucket;
        this.client = client;
        this.clientConfig = clientConfig;
        this.ticketLifetimeSeconds = ticketLifetimeSeconds;
        this.downloadLifetimeSeconds = downloadLifetimeSeconds;
        this.uploadMethod = uploadMethod;
        registerSwappableInstance(this);
    }

    /**
     * Puts a memory twin under this bucket in place, for `lambder/testing`:
     * every LambderUploadBucket member answers from the twin from then on.
     * The twin signs with this bucket's own lifetimes and upload method, so a
     * client takes the path against it that it takes against this bucket.
     * Keyed by a symbol no entry point exports; see registerSwappableInstance.
     */
    [LAMBDER_BACKEND_SWAP](twins: { uploadBucket(options: LambderMemoryUploadBucketOptions): LambderUploadBucket }): void {
        const twin = twins.uploadBucket({
            ticketLifetimeSeconds: this.ticketLifetimeSeconds,
            downloadLifetimeSeconds: this.downloadLifetimeSeconds,
            uploadMethod: this.uploadMethod,
        });
        delegateToTwin<LambderUploadBucket>(this, twin, UPLOAD_BUCKET_MEMBERS);
    }

    async issueUploadTicket({ objectKey, fileFacts, uploadRule, lifetimeSeconds = this.ticketLifetimeSeconds, object }: {
        objectKey: string;
        fileFacts: LambderUploadFileFacts;
        uploadRule: LambderUploadRule;
        lifetimeSeconds?: number;
        object?: LambderUploadObjectOptions;
    }): Promise<LambderUploadTicket> {
        assertPinnedObjectKey(objectKey);
        assertSignatureLifetime(lifetimeSeconds, "lifetimeSeconds");
        assertObjectOptions(object);
        refuseUnacceptedUpload(uploadRule, fileFacts);
        if(this.uploadMethod === "PUT") return this.issuePutTicket(objectKey, fileFacts, lifetimeSeconds, object);
        const [{ client }, { createPresignedPost }] = await Promise.all([this.s3(), this.loadPresignedPostSdk()]);
        const post = await createPresignedPost(client, {
            Bucket: this.bucket,
            Key: objectKey,
            Expires: lifetimeSeconds,
            // Each field is also an exact-match condition of the signed policy.
            Fields: {
                "Content-Type": fileFacts.mimeType,
                "x-amz-checksum-algorithm": "SHA256",
                "x-amz-checksum-sha256": fileFacts.sha256Base64,
                ...uploadObjectFormFields(object),
            },
            Conditions: [["content-length-range", fileFacts.byteSize, fileFacts.byteSize]],
        });
        return { method: "POST", uploadUrl: post.url, formFields: post.fields, expiresAt: Date.now() + lifetimeSeconds * 1000 };
    }

    /**
     * A presigned PUT. Every header the ticket hands the browser is signed
     * into the URL, and so is the length, which the browser sets from the
     * body itself; the `x-amz-` ones are kept as headers rather than moved
     * into the query, so the store checks the body against the checksum.
     */
    private async issuePutTicket(
        objectKey: string,
        fileFacts: LambderUploadFileFacts,
        lifetimeSeconds: number,
        object: LambderUploadObjectOptions | undefined,
    ): Promise<LambderUploadTicket> {
        const headers: Record<string, string> = {
            "content-type": fileFacts.mimeType,
            "x-amz-checksum-sha256": fileFacts.sha256Base64,
            ...uploadObjectHeaders(object),
        };
        const [{ sdk, client }, { getSignedUrl }] = await Promise.all([this.s3(), this.loadRequestPresignerSdk()]);
        const tags = Object.entries(object?.tags ?? {});
        const metadata = Object.entries(object?.metadata ?? {});
        const uploadUrl = await getSignedUrl(client, new sdk.PutObjectCommand({
            Bucket: this.bucket,
            Key: objectKey,
            ContentType: fileFacts.mimeType,
            ContentLength: fileFacts.byteSize,
            ChecksumSHA256: fileFacts.sha256Base64,
            ...(tags.length ? { Tagging: new URLSearchParams(tags).toString() } : {}),
            ...(metadata.length ? { Metadata: Object.fromEntries(metadata.map(([name, value]) => [name.toLowerCase(), value])) } : {}),
            ...(object?.cacheControl !== undefined ? { CacheControl: object.cacheControl } : {}),
            ...(object?.contentDisposition ? { ContentDisposition: contentDispositionHeader(object.contentDisposition) } : {}),
        }), {
            expiresIn: lifetimeSeconds,
            signableHeaders: new Set([...Object.keys(headers), "content-length"]),
            unhoistableHeaders: new Set(Object.keys(headers).filter((name) => name.startsWith("x-amz-"))),
        });
        // What the URL is signed for must be what the ticket sends, or the
        // store refuses every upload with it: said here, where it is written,
        // rather than as a refused upload in a browser.
        const signed = (new URL(uploadUrl).searchParams.get("X-Amz-SignedHeaders") ?? "").split(";").filter((name) => name !== "host" && name !== "content-length");
        const sent = Object.keys(headers);
        if(signed.length !== sent.length || !sent.every((name) => signed.includes(name))){
            throw new Error(`LambderS3UploadBucket: a PUT ticket's URL is signed for [${signed.join(", ")}] but the ticket sends [${sent.join(", ")}]`);
        }
        return { method: "PUT", uploadUrl, headers, expiresAt: Date.now() + lifetimeSeconds * 1000 };
    }

    async verifyUploadedObject({ objectKey, fileFacts }: { objectKey: string; fileFacts: Pick<LambderUploadFileFacts, "byteSize" | "sha256Base64"> }): Promise<LambderUploadVerdict> {
        const { sdk, client } = await this.s3();
        let head;
        try{
            head = await client.send(new sdk.HeadObjectCommand({ Bucket: this.bucket, Key: objectKey, ChecksumMode: "ENABLED" }));
        }catch(err){
            if(MISSING_OBJECT_ERROR_NAMES.includes((err as { name?: string }).name ?? "")) return { verified: false, reason: "objectMissing" };
            throw err;
        }
        const matches = head.ContentLength === fileFacts.byteSize && head.ChecksumSHA256 === fileFacts.sha256Base64;
        return matches ? { verified: true } : { verified: false, reason: "factsMismatch" };
    }

    async issueDownloadUrl({ objectKey, lifetimeSeconds = this.downloadLifetimeSeconds, contentDisposition }: {
        objectKey: string;
        lifetimeSeconds?: number;
        contentDisposition?: LambderUploadContentDisposition;
    }): Promise<string> {
        assertSignatureLifetime(lifetimeSeconds, "lifetimeSeconds");
        const [{ sdk, client }, { getSignedUrl }] = await Promise.all([this.s3(), this.loadRequestPresignerSdk()]);
        return getSignedUrl(client, new sdk.GetObjectCommand({
            Bucket: this.bucket,
            Key: objectKey,
            // Signed into the link: S3 answers with this header for its reads alone.
            ...(contentDisposition ? { ResponseContentDisposition: contentDispositionHeader(contentDisposition) } : {}),
        }), { expiresIn: lifetimeSeconds });
    }

    async readObject(objectKey: string): Promise<Uint8Array> {
        const { sdk, client } = await this.s3();
        const object = await client.send(new sdk.GetObjectCommand({ Bucket: this.bucket, Key: objectKey }));
        if(!object.Body) throw new Error(`LambderS3UploadBucket.readObject: no body under ${objectKey}`);
        return object.Body.transformToByteArray();
    }

    async writeObject({ objectKey, body, mimeType, sha256Base64, object }: { objectKey: string; body: Uint8Array; mimeType: string; sha256Base64?: string; object?: LambderUploadObjectOptions }): Promise<void> {
        assertObjectOptions(object);
        const { sdk, client } = await this.s3();
        const tags = Object.entries(object?.tags ?? {});
        const metadata = Object.entries(object?.metadata ?? {});
        await client.send(new sdk.PutObjectCommand({
            Bucket: this.bucket,
            Key: objectKey,
            Body: body,
            ContentType: mimeType,
            ...(tags.length ? { Tagging: new URLSearchParams(tags).toString() } : {}),
            ...(metadata.length ? { Metadata: Object.fromEntries(metadata.map(([name, value]) => [name.toLowerCase(), value])) } : {}),
            ...(object?.cacheControl !== undefined ? { CacheControl: object.cacheControl } : {}),
            ...(object?.contentDisposition ? { ContentDisposition: contentDispositionHeader(object.contentDisposition) } : {}),
            // A digest the caller already has is sent as it is; otherwise the
            // SDK computes it. Either way S3 checks the body against it and
            // stores it, which is what verifyUploadedObject reads back.
            ...(sha256Base64 !== undefined ? { ChecksumSHA256: sha256Base64 } : { ChecksumAlgorithm: "SHA256" as const }),
        }));
    }

    async copyObject({ fromObjectKey, toObjectKey }: { fromObjectKey: string; toObjectKey: string }): Promise<void> {
        const { sdk, client } = await this.s3();
        await client.send(new sdk.CopyObjectCommand({
            Bucket: this.bucket,
            // The source is named as a URL path, so a key's own characters are escaped and its slashes kept.
            CopySource: `${this.bucket}/${fromObjectKey.split("/").map(encodeURIComponent).join("/")}`,
            Key: toObjectKey,
        }));
    }

    async deleteObject(objectKey: string): Promise<void> {
        const { sdk, client } = await this.s3();
        await client.send(new sdk.DeleteObjectCommand({ Bucket: this.bucket, Key: objectKey }));
    }

    private async s3(): Promise<{ sdk: ClientSdk; client: S3Client }> {
        this.clientSdk ??= import("@aws-sdk/client-s3").catch(installHint("@aws-sdk/client-s3", "LambderS3UploadBucket", () => { this.clientSdk = undefined; }));
        const sdk = await this.clientSdk;
        this.client ??= new sdk.S3Client(this.clientConfig ?? {});
        return { sdk, client: this.client };
    }

    private loadPresignedPostSdk(): Promise<PresignedPostSdk> {
        this.presignedPostSdk ??= import("@aws-sdk/s3-presigned-post").catch(installHint("@aws-sdk/s3-presigned-post", "LambderS3UploadBucket", () => { this.presignedPostSdk = undefined; }));
        return this.presignedPostSdk;
    }

    private loadRequestPresignerSdk(): Promise<RequestPresignerSdk> {
        this.requestPresignerSdk ??= import("@aws-sdk/s3-request-presigner").catch(installHint("@aws-sdk/s3-request-presigner", "LambderS3UploadBucket", () => { this.requestPresignerSdk = undefined; }));
        return this.requestPresignerSdk;
    }
}
