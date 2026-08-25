export function toProjectSummary(project) {
    return {
        id: project.id,
        slug: project.slug,
        name: project.name,
        description: project.description,
        createdAt: project.createdAt,
        updatedAt: project.updatedAt,
        counts: {
            requests: project.requests.length,
            variables: project.variables.length,
            environments: project.environments.length,
            testCases: project.testCases.length,
            stressConfigurations: project.stressConfigurations.length
        }
    };
}
//# sourceMappingURL=project.model.js.map