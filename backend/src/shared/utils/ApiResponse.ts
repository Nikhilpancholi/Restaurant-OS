export class ApiResponse<T> {
  public readonly success: boolean;
  public readonly message: string;
  public readonly data: T;

  constructor(
    message: string,
    data: T
  ) {
    this.success = true;
    this.message = message;
    this.data = data;
  }
}

/* 
Standard API Response

Instead of manually doing this everywhere:

res.status(200).json({
  success: true,
  message: "Employees fetched successfully",
  data: employees,
});

we'll create a reusable response utility
*/

/*
The <T> makes the response type-safe.

For example, if data is an employee object, TypeScript knows that T represents that employee type.
*/






/* 
Using it in a controller

Later we'll write:

res.status(200).json(
  new ApiResponse(
    "Employees fetched successfully",
    employees
  )
);

which produces:

{
  "success": true,
  "message": "Employees fetched successfully",
  "data": []
}

For creation:

res.status(201).json(
  new ApiResponse(
    "Employee created successfully",
    employee
  )
);

Same structure, different HTTP status.
*/