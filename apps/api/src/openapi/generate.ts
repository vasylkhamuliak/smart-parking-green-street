import 'reflect-metadata';
import { RequestMethod } from '@nestjs/common';
import { HTTP_CODE_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { writeFileSync } from 'node:fs';
import { AccountController } from '../account/account.module.ts';
import { AdminController } from '../admin/admin.module.ts';
import { HealthController } from '../health.controller.ts';
import { MembersController } from '../members/members.module.ts';
import { ParkingController } from '../parking/parking.module.ts';
import { StatisticsController } from '../statistics/statistics.module.ts';
import { YardsController } from '../yards.controller.ts';
import { SceneController } from '../scene/scene.module.ts';
import { digest, ref, schemas, uuid } from './schemas.ts';

type SchemaName = keyof typeof schemas;
interface Contract {
  response?: SchemaName;
  body?: SchemaName;
  auth?: boolean;
  sessionCookie?: boolean;
  summary: string;
  errors?: number[];
}
const operations = {
  health: { check: { response: 'Health', summary: 'Check database availability', errors: [503] } },
  auth: {
    account: { response: 'AccountState', summary: 'Read the current browser account' },
    signIn: { body: 'Credentials', response: 'Account', summary: 'Sign in and rotate the session', errors: [401, 429] },
    signOut: { sessionCookie: true, body: 'Empty', summary: 'Revoke the browser session and clear its cookie' },
    register: {
      body: 'Credentials',
      response: 'Account',
      summary: 'Create an account',
      errors: [409, 429],
    },
    join: { body: 'Join', response: 'Joined', summary: 'Redeem an invitation', errors: [401, 404, 409, 429] },
  },
  account: {
    yards: { auth: true, response: 'OwnYards', summary: 'Read the own yards as they are now, and the own requests' },
    managed: { auth: true, response: 'ManagedYards', summary: 'Read the yards that this account administers' },
    leave: { auth: true, summary: 'Leave a yard with the own cars', errors: [400, 403, 404] },
    share: {
      auth: true,
      body: 'Share',
      response: 'Share',
      summary: 'Show the own phone to the neighbours of one yard, or hide it',
      errors: [404],
    },
    cancel: { auth: true, summary: 'Cancel a waiting request to join', errors: [400, 403, 404] },
    cars: { auth: true, response: 'OwnCars', summary: 'Read the own cars by yard, and the phone' },
    changePhone: { auth: true, body: 'Phone', response: 'Phone', summary: 'Change or clear the own phone' },
    readPhoneNotice: { auth: true, body: 'PhoneNotice', summary: 'Confirm that the notice about the phone was read' },
    profile: { auth: true, response: 'Profile', summary: 'Read the own profile' },
    changeProfile: {
      auth: true,
      body: 'ProfileChange',
      response: 'Profile',
      summary: 'Change the own name, and the email with the password',
      errors: [409, 429],
    },
    changePassword: {
      auth: true,
      sessionCookie: true,
      body: 'PasswordChange',
      summary: 'Change the own password and sign out every other device',
      errors: [429],
    },
    remove: {
      auth: true,
      sessionCookie: true,
      body: 'PasswordProof',
      summary: 'Delete the own account with its cars',
      errors: [429],
    },
  },
  admin: {
    list: {
      auth: true,
      response: 'AdminYardPage',
      summary: 'Find yards as an application administrator',
      errors: [400, 403],
    },
    remove: {
      auth: true,
      summary: 'Delete a yard with everything in it, as an application administrator',
      errors: [400, 403, 404],
    },
    changeUser: {
      auth: true,
      body: 'AccountChange',
      response: 'AdminUser',
      summary: 'Change the name and email of an account, as an application administrator',
      errors: [403, 404, 409],
    },
    removeUser: {
      auth: true,
      summary: 'Delete an account with its cars, as an application administrator',
      errors: [400, 403, 404],
    },
    decide: {
      auth: true,
      body: 'Decision',
      response: 'AdminYard',
      summary: 'Approve or reject a yard, or take the decision back, as an application administrator',
      errors: [403, 404],
    },
    yard: {
      auth: true,
      response: 'AdminYard',
      summary: 'Read one yard as an application administrator',
      errors: [400, 403, 404],
    },
    appoint: {
      auth: true,
      body: 'Appointment',
      response: 'AdminYard',
      summary: 'Make an account an administrator of a yard, as an application administrator',
      errors: [403, 404],
    },
    dismiss: {
      auth: true,
      response: 'AdminYard',
      summary: 'Make an administrator of a yard a resident of it, as an application administrator',
      errors: [400, 403, 404],
    },
    user: {
      auth: true,
      response: 'AdminUser',
      summary: 'Read one account as an application administrator',
      errors: [400, 403, 404],
    },
    resetPassword: {
      auth: true,
      body: 'Empty',
      response: 'NewPassword',
      summary: 'Replace the password of an account and end its sessions, as an application administrator',
      errors: [403, 404],
    },
    summary: {
      auth: true,
      response: 'AdminSummary',
      summary: 'Count yards and accounts as an application administrator',
      errors: [403],
    },
    users: {
      auth: true,
      response: 'AdminUserPage',
      summary: 'List accounts as an application administrator',
      errors: [400, 403],
    },
  },
  parking: {
    state: { auth: true, response: 'ParkingState', summary: 'Read the cars that stand in a yard', errors: [400, 404] },
    park: {
      auth: true,
      body: 'Park',
      response: 'ParkingState',
      summary: 'Mark an own or unknown car at a place',
      errors: [404, 409, 422, 429],
    },
    leave: { auth: true, body: 'Empty', response: 'ParkingState', summary: 'End a mark', errors: [404] },
    move: {
      auth: true,
      body: 'Move',
      response: 'ParkingState',
      summary: 'Move a standing car, as a yard or application administrator',
      errors: [404, 409, 422],
    },
    confirm: {
      auth: true,
      body: 'Empty',
      response: 'ParkingState',
      summary: 'Confirm that a car still stands there',
      errors: [404, 409, 422],
    },
    addCar: { auth: true, body: 'AddCar', response: 'ParkingState', summary: 'Add an own car', errors: [404, 429] },
    changeCar: {
      auth: true,
      body: 'CarChange',
      response: 'ParkingState',
      summary: 'Change the name, size or plate of an own car',
      errors: [404],
    },
    contact: {
      auth: true,
      body: 'Contact',
      response: 'ParkingState',
      summary: 'Save the own phone number and who may see it',
      errors: [404],
    },
    removeCar: { auth: true, body: 'Empty', response: 'ParkingState', summary: 'Remove an own car', errors: [404] },
  },
  statistics: {
    get: {
      auth: true,
      response: 'YardStatistics',
      summary: 'Read private hourly yard statistics as a yard administrator',
      errors: [400, 403, 404],
    },
  },
  yards: {
    list: { auth: true, response: 'YardPage', summary: 'List yards in the current account', errors: [400] },
    create: {
      auth: true,
      body: 'CreateYard',
      response: 'StoredYard',
      summary: 'Create a yard with an account-scoped draft UUID. It waits for review',
      errors: [409, 422, 429],
    },
    get: {
      auth: true,
      response: 'StoredYard',
      summary: 'Read the current layout and editor snapshot',
      errors: [400, 404],
    },
    update: {
      auth: true,
      body: 'UpdateYard',
      response: 'StoredYard',
      summary: 'Save a layout revision as a yard administrator',
      errors: [404, 409, 422],
    },
    place: {
      auth: true,
      body: 'Place',
      response: 'Place',
      summary: 'Store the address and point of a yard, as its administrator',
      errors: [404],
    },
    resubmit: {
      auth: true,
      body: 'Empty',
      response: 'ReviewState',
      summary: 'Send a rejected yard to review again, as its administrator',
      errors: [404, 409, 429],
    },
    removeMember: {
      auth: true,
      summary: 'Take a resident out of the yard, as its administrator',
      errors: [400, 403, 404],
    },
    people: {
      auth: true,
      response: 'YardMembers',
      summary: 'List the members of a yard, as a yard or application administrator',
      errors: [400, 403, 404],
    },
    invite: {
      auth: true,
      body: 'Empty',
      response: 'Invitation',
      summary: 'Issue an invitation as a yard administrator',
      errors: [404],
    },
    invitations: {
      auth: true,
      response: 'ActiveInvitations',
      summary: 'Read the invitations that still work',
      errors: [400, 403, 404],
    },
    revokeInvitation: {
      auth: true,
      body: 'Empty',
      summary: 'Revoke an invitation that still works',
      errors: [400, 403, 404],
    },
    directory: {
      auth: true,
      response: 'DirectoryPage',
      summary: 'Find listed yards by name',
      errors: [400, 429],
    },
    ask: {
      auth: true,
      body: 'Empty',
      response: 'JoinState',
      summary: 'Ask to join a listed yard',
      errors: [404, 409],
    },
    waiting: {
      auth: true,
      response: 'JoinRequestPage',
      summary: 'List waiting requests, as a yard or application administrator',
      errors: [400, 403, 404],
    },
    decide: {
      auth: true,
      body: 'JoinDecision',
      summary: 'Approve or reject a request, as a yard or application administrator',
      errors: [403, 404],
    },
    search: {
      auth: true,
      response: 'YardSearch',
      summary: 'Read whether the yard is in the search',
      errors: [403, 404],
    },
    setSearch: {
      auth: true,
      body: 'YardSearch',
      response: 'YardSearch',
      summary: 'Put the yard in the search or take it out, as its administrator',
      errors: [404, 409],
    },
    car: { auth: true, response: 'YardCar', summary: 'Read a car in the given yard', errors: [400, 404] },
  },
  scene: {
    scene: { auth: true, response: 'YardSceneState', summary: 'Read how a yard looks', errors: [400, 404] },
    storeScene: {
      auth: true,
      body: 'SceneBody',
      response: 'YardSceneState',
      summary: 'Store how a yard looks, as its administrator',
      errors: [404, 422],
    },
    removeScene: {
      auth: true,
      response: 'YardSceneState',
      summary: 'Remove the look of a yard',
      errors: [400, 403, 404],
    },
    photo: { auth: true, response: 'YardPhotoState', summary: 'Read the photo under the plan', errors: [400, 404] },
    storePhoto: {
      auth: true,
      body: 'PhotoBody',
      response: 'YardPhotoState',
      summary: 'Store or move the photo under the plan, as the yard administrator',
      errors: [404, 422],
    },
    removePhoto: {
      auth: true,
      response: 'YardPhotoState',
      summary: 'Remove the photo under the plan',
      errors: [400, 403, 404],
    },
  },
} satisfies Record<string, Record<string, Contract>>;
const json = (name: SchemaName) => ({ 'application/json': { schema: ref(name) } });
const requestId = { 'X-Request-ID': { schema: uuid } };

const paths: Record<string, Record<string, object>> = {};
for (const [tag, controller] of Object.entries({
  health: HealthController,
  auth: MembersController,
  yards: YardsController,
  account: AccountController,
  admin: AdminController,
  parking: ParkingController,
  scene: SceneController,
  statistics: StatisticsController,
})) {
  const base: string = Reflect.getMetadata(PATH_METADATA, controller);
  const contracts: Record<string, Contract> = operations[tag as keyof typeof operations];
  for (const operation of Object.getOwnPropertyNames(controller.prototype)) {
    const { value: handler } = Object.getOwnPropertyDescriptor(controller.prototype, operation)!;
    const method: RequestMethod | undefined = Reflect.getMetadata(METHOD_METADATA, handler);
    if (method === undefined) continue;
    const contract = contracts[operation];
    if (!contract) throw new Error('Missing OpenAPI operation ' + operation);
    delete contracts[operation];
    const part: string = Reflect.getMetadata(PATH_METADATA, handler);
    const path = ('/' + base + (part === '/' ? '' : '/' + part)).replace(/:(\w+)/g, '{$1}');
    const status = Reflect.getMetadata(HTTP_CODE_METADATA, handler) ?? (method === RequestMethod.POST ? 201 : 200);
    const parameters: object[] = [...path.matchAll(/\{(\w+)\}/g)].map((match) => ({
      in: 'path',
      name: match[1],
      required: true,
      schema: match[1] === 'invitationId' ? digest : uuid,
    }));
    if (contract.body)
      parameters.push({
        in: 'header',
        name: 'Origin',
        required: true,
        schema: { type: 'string', format: 'uri' },
      });
    if (tag === 'admin' && operation === 'list')
      parameters.push({
        in: 'query',
        name: 'status',
        schema: { enum: ['PENDING', 'APPROVED', 'REJECTED', 'ALL', 'NO_ADMIN'] },
      });
    if (tag === 'admin' && (operation === 'list' || operation === 'users'))
      parameters.push({ in: 'query', name: 'query', schema: { type: 'string', maxLength: 120 } });
    if (tag === 'statistics')
      parameters.push({ in: 'query', name: 'day', required: true, schema: { type: 'string', format: 'date' } });
    if (operation === 'directory')
      parameters.push(
        { in: 'query', name: 'query', required: true, schema: { type: 'string', minLength: 2, maxLength: 120 } },
        { in: 'query', name: 'after', schema: uuid },
      );
    if (operation === 'waiting')
      parameters.push(
        { in: 'query', name: 'limit', schema: { type: 'integer', minimum: 1, maximum: 100, default: 25 } },
        { in: 'query', name: 'after', schema: uuid },
      );
    if (operation === 'list' || operation === 'users')
      parameters.push(
        { in: 'query', name: 'limit', schema: { type: 'integer', minimum: 1, maximum: 100, default: 25 } },
        { in: 'query', name: 'after', schema: uuid },
        ...(tag === 'yards'
          ? [
              {
                in: 'query',
                name: 'recent',
                description: 'Most recently saved first, without a cursor',
                schema: { type: 'integer', enum: [1] },
              },
            ]
          : []),
      );

    const errors = new Set([
      ...(contract.auth ? [401] : []),
      ...(contract.body ? [400, 403, 413] : []),
      ...(contract.errors ?? []),
      500,
    ]);
    (paths[path] ??= {})[RequestMethod[method]!.toLowerCase()] = {
      operationId: tag + '_' + operation,
      tags: [tag],
      summary: contract.summary,
      ...(contract.auth && { security: [{ localSession: [] }, { secureSession: [] }] }),
      ...(parameters.length > 0 && { parameters }),
      ...(contract.body && { requestBody: { required: true, content: json(contract.body) } }),
      responses: {
        [status]: {
          description: contract.summary,
          headers: {
            ...requestId,
            ...(contract.sessionCookie && {
              'Set-Cookie': { schema: { type: 'string' }, description: 'Browser session cookie' },
            }),
          },
          ...(contract.response && { content: json(contract.response) }),
        },
        ...Object.fromEntries(
          [...errors].map((error) => [
            error,
            {
              description: 'HTTP ' + error,
              headers: requestId,
              content: json(error === 503 ? 'Health' : 'Error'),
            },
          ]),
        ),
      },
    };
  }
  if (Object.keys(contracts).length) throw new Error('Unmatched OpenAPI operations in ' + tag);
}

const document = {
  openapi: '3.1.0',
  info: { title: 'Smart Parking Green Street', version: '1.0.0' },
  servers: [{ url: '/api' }],
  paths,
  components: {
    securitySchemes: {
      localSession: { type: 'apiKey', in: 'cookie', name: 'spgs_session' },
      secureSession: { type: 'apiKey', in: 'cookie', name: '__Host-spgs_session' },
    },
    schemas,
  },
};
writeFileSync(process.argv[2] ?? '../../docs/openapi.json', JSON.stringify(document, null, 2) + '\n');
