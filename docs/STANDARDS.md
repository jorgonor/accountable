## Line endings

CRLF is the repo standard line end for all text files
Do not reformat files to LF, and do not commit mixed line endings.

## Clean code standards

1. At most four dependencies in a class
2. Python should use snake_case for methods, class names and variables.
3. TypeScript should use camelCase for variables and PascalCase for class names and types.
4. Methods should not have high cyclomatic complexity.
5. Never use tabs, always use 4 spaces for indentation.
6. Follow Single Responsibility principle
7. Follow Dependency Inversion
8. Follow Open-Closed Principle
9. Promote the user of known software design patterns.
10. Evaluate using pre-existing libraries with wide community support instead of writing all the code from scratch.
11. Frontend code should only share components in files when the component is less than five lines. If it is not, a new component source file is required.

## Testing

Before writing tests, evaluate if they do really add value or if they keep a contract in the codebase.
Don't add a lot of unit tests ending up in slopification.

## Performance

Write code that has a good performance / maintainibility rate. Consider performance an important point in your process.