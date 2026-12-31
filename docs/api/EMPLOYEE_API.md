# Employee role selection

Use `GET /api/v1/employees/assignable-roles` to populate the employee form.
Send `Authorization: Bearer <accessToken>`. No request body or query parameters are required.

## Successful response

A `200 OK` response contains `data.roles` sorted by name in ascending order.
Each role has a string ID, a string name and a description that can be a string or null.
An empty result returns `roles: []`.

```json
{
  "success": true,
  "message": "Assignable roles fetched successfully",
  "data": {
    "roles": [
      { "id": "example-manager", "name": "MANAGER", "description": null },
      { "id": "example-waiter", "name": "WAITER", "description": "Table service" }
    ]
  }
}
```

## Access and assignment

- ADMIN sees and can assign all non-deleted roles.
- MANAGER sees and can assign all non-deleted roles except ADMIN, including MANAGER.
- Missing or invalid credentials and inactive accounts return `401`. Other authenticated roles receive `403`.

Use the selected ID as `roleId` in `POST /api/v1/employees` (required) or
`PATCH /api/v1/employees/:id` (optional). Both operations recheck the role.
Unknown and soft-deleted role IDs return `404`. A manager assigning ADMIN receives `403`.
Target restrictions still apply. Managers cannot edit admins, and employees cannot change their own role.

In Postman, run **Employees > List Assignable Roles** and copy the selected ID into the
`roleId` variable before submitting the employee request.
